# Design Decisions & Viva Notes

Study this before the viva. Each section is one decision, the reason, and the class concept
behind it. Mapped to: caching, consistent hashing, CAP/PACELC, eventual consistency, batching,
decay, queue-like write handling.

---

## 0. Method & non-functional stance

We followed: **understand → functional reqs → non-functional reqs → scale estimate → design**
(never jump to "use a Trie"). The scale numbers from class drive everything: ~200K searches/sec,
~2M typeahead reads/sec (≈10 keystrokes per search), ~320 TB over 20 years → **must shard**, and the
system is **both read- and write-heavy**.

Non-functional choice via **PACELC**: counts being slightly stale is invisible to users, so during a
**P**artition we pick **A**vailability, and **E**lse we pick **L**atency. This is a **PA/EL** system —
**eventual consistency** is acceptable, which is what unlocks caching + batching.

---

## 1. Two stores (Postgres + Redis)

- **PostgreSQL = source of truth**, `query → (total_count, recent_count)`. Written only by the batch
  writer. Why SQL: structured data, never-edited query strings, simple updates, durable.
- **Redis = fast read layer**, `prefix → top-10 list`. Users read from here. Why Redis: an in-memory
  KV store answers in <1ms and absorbs the 2M reads/sec that Postgres shouldn't.

The read path and write path are deliberately different (class: "users read the KV store; workers
update the primary DB").

## 2. Why a KV cache, not a Trie

A Trie *looks* right for prefix search, but: (a) at 320 TB it must shard, and a Trie has **hard
parent→child dependencies** so you can't place `w`, `wh`, `wha` on different shards; (b) hot prefixes
(`what`, `why`) overload one shard. Once you augment a Trie to store top-K per node, each node is just
`prefix → list` — a **key-value pair**. So drop the Trie and store `prefix → top-10` directly: now keys
are **independent**, which is exactly what makes **consistent hashing** possible. (On a cache miss we
recompute the list from Postgres with an indexed prefix range scan — `WHERE query LIKE 'jav%'` using a
`text_pattern_ops` index.)

## 3. Consistent hashing + virtual nodes  (`backend/src/cache/ring.js`)

Hash every node to many points on a ring (≈150 **virtual nodes** each), hash the prefix, and the prefix
is owned by the first node clockwise. Why not `hash % N`? Modulo remaps ~(N−1)/N of all keys when you
add/remove a node — catastrophic for a cache; the ring moves only ~**1/N**. Virtual nodes stop one node
from owning a lopsided arc. `GET /cache/debug?prefix=` shows the chosen node; `GET /cache/stats` shows
keys spread roughly evenly across `redis-0/1/2`.

## 4. Cache strategy (`backend/src/cache/cache.js`)

**Cache-aside**: check Redis → on a miss read Postgres and store the result. Key = `suggest:<mode>:<prefix>`,
routed to a node **by the prefix** (so both modes of a prefix co-locate and `/cache/debug` is meaningful).
**Invalidation** = TTL (`CACHE_TTL_SECONDS`, set in `cache.js` with Redis `EX`) as the backstop **plus**
deleting a query's cached prefixes right after each batch flush. (TTL + invalidate-on-write is the simplest
effective option vs write-through.)
**Eviction (LRU)** = each Redis node runs with `--maxmemory 256mb --maxmemory-policy allkeys-lru`
(set in `docker-compose.yml`), so when a node fills up it drops the **least-recently-used** key — the
~99% default eviction policy from class. We let Redis do LRU rather than hand-coding it; that is the
whole point of using Redis as the cache.

## 5. Same `/suggest` for both ranking modes

Ranking is internal. Default mode comes from `RANKING_MODE`; a request may override it with the
**`X-Ranking-Mode` header** (the UI toggle sends it). The **route stays `GET /suggest?q=`** and the JSON
shape is identical — only the SQL `ORDER BY` changes:
- **basic:** `ORDER BY total_count DESC`
- **trending:** `ORDER BY (total_count + RECENCY_ALPHA * recent_count) DESC`

## 6. Trending / recency  (`backend/src/jobs/decayJob.js`)

The 5 viva questions, answered:
1. **How is recent activity tracked?** Each search bumps `recent_count` (via the batch flush).
2. **How does it affect ranking?** Trending score = `total_count + α·recent_count`, so a surging query
   climbs above an all-time giant that nobody searches now.
3. **Why doesn't a short spike rank forever?** A periodic **decay** job does `recent_count *= DECAY_FACTOR`
   (e.g. ×0.9), so activity fades unless it keeps happening.
4. **How is the cache kept fresh when rankings change?** Short TTL + invalidate-the-prefixes after each
   flush; the trending list endpoint is computed live.
5. **Trade-offs?** Freshness vs latency vs simplicity: more frequent decay/lower TTL = fresher but more DB/cache
   churn; we picked simple periodic decay + TTL, accepting eventual consistency.

(Class also mentioned weekly counters, sliding windows, and EMA — decay is the simplest to build and explain.)

## 7. Batch writes  (`backend/src/jobs/batchWriter.js`)

`/search` never writes to Postgres. It adds to an in-memory `Map` that **aggregates duplicates**; a timer
(or hitting `BATCH_SIZE`) flushes the whole buffer in **one** `INSERT ... ON CONFLICT DO UPDATE` (via
`UNNEST`). So N searches for one query become a single `+N` write — the reduction is visible in `/stats`
(`db.writes` ≪ `searches_submitted`). This is the queue-like write handling from class (the in-memory buffer
stands in for a Kafka consumer).

**Failure trade-off:** the buffer is RAM, so a hard crash loses the un-flushed window. That's acceptable —
popularity counts are approximate and losing a few seconds never changes the ranking. A graceful shutdown
flushes first (`SIGTERM` handler). Production durability would use a real queue (Kafka) the consumer can replay.
*(Sampling — process only ~10% of events — is the more aggressive alternative from class; we chose lossless
batching.)*

## 8. Docker

Postgres + 3 Redis nodes + backend + frontend in one `docker compose up --build`, so it runs identically on
the instructor's machine — solving the cross-machine setup problem the class flagged.

---

## One-line tour of each module

| File | What it is |
|------|-----------|
| `db/queries.js` | all SQL: prefix search (basic/trending), batched UPSERT, decay, seed |
| `cache/ring.js` | consistent-hash ring with virtual nodes (md5 + binary search) |
| `cache/cache.js` | one Redis client per node; get/set(TTL)/invalidate/debug routed via the ring |
| `jobs/batchWriter.js` | in-memory buffer → one batched write every 2s / 200 queries |
| `jobs/decayJob.js` | `recent_count *= DECAY_FACTOR` on a timer (trending fade) |
| `services/suggestService.js` | cache-aside read path |
| `services/searchService.js` | write path: buffer the search, return immediately |
| `utils/metrics.js` | p95 latency, cache hit rate, DB read/write counters behind `/stats` |
| `server.js` | startup: create schema, seed-if-empty, start jobs, serve API |
