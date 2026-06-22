# Search Typeahead — HLD101 Project

A complete, Dockerized Search Typeahead system: **React + Vite** frontend, **Node + Express**
backend, **PostgreSQL** as the source of truth, and **Redis across 3 logical nodes** as a
distributed cache routed by **consistent hashing**. It supports popularity ranking,
recency-aware *trending* ranking (same endpoint), and **batch writes** to keep the database calm.

Built to match the class design (KV cache `prefix → top-10`, SQL `query → count`,
consistent hashing, batching, decay) so every part is explainable in a viva.

---

![Search Typeahead UI](docs/screenshots/typeahead-app.png)

## Run it (one command)

Requires Docker Desktop (running).

```bash
cd typeahead
docker compose up --build
```

This starts 5 containers — `postgres`, `redis-0/1/2`, `backend`, `frontend`. On the first
run the backend **auto-creates the schema and seeds ~150,000 queries** from
`data/query_count.csv` (give it ~20-40s; the backend turns healthy when it's ready).

- **Frontend:** http://localhost:3000
- **Backend API:** http://localhost:8080

Stop with `Ctrl-C`, or `docker compose down` (add `-v` to also wipe the Postgres volume).

### Running without Docker (optional, for development)

```bash
# needs a local Postgres + at least one Redis; then:
cd backend && npm install
DATABASE_URL=postgres://USER:PASS@localhost:5432/typeahead \
REDIS_NODES=localhost:6379 DATASET_PATH=../data/query_count.csv npm start
cd ../frontend && npm install && npm run dev   # http://localhost:5173
```

---

## Dataset

`data/query_count.csv` — **150,000 real search queries** with frequency counts
(`query,count`, header row, already lowercase; many are multi-word like `bank of america`).
Ingestion sets `total_count` from the file and **`recent_count = 0`** — recency is *runtime*
data, never stored in the dataset. Re-running the seed is idempotent.

---

## API (summary — full details in [API.md](API.md))

| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET  | `/suggest?q=<prefix>` | Top-10 suggestions (header `X-Ranking-Mode: basic\|trending`) |
| POST | `/search` | Submit a search → `{ "message": "Searched" }` (buffered write) |
| GET  | `/cache/debug?prefix=<p>` | Which Redis node owns the prefix + hit/miss |
| GET  | `/trending` | Top recency-trending queries |
| GET  | `/cache/stats` · `/stats` | Per-node spread · latency p95, hit rate, DB read/write counts |

```bash
curl "localhost:8080/suggest?q=jav"
curl -H "X-Ranking-Mode: trending" "localhost:8080/suggest?q=jav"
curl -XPOST localhost:8080/search -H 'Content-Type: application/json' -d '{"query":"world cup"}'
curl "localhost:8080/cache/debug?prefix=jav"
```

---

## How it works (the short version)

```
Browser ──► nginx (frontend) ──► Express backend
                                   │  read: cache-aside        write: buffer (no sync DB write)
                                   ▼                                  │ flush every 2s / 200 queries
                        Redis ring (redis-0/1/2)  ◄── invalidate ─────┤ one batched UPSERT
                                   │ miss                              ▼
                                   └────────────────────────►  PostgreSQL (query, total_count, recent_count)
                                                                       ▲ decay job: recent_count *= 0.9
```

- **Read** (`/suggest`): check Redis (node chosen by the consistent-hash ring); on a miss query
  Postgres, then cache the top-10 with a TTL.
- **Write** (`/search`): drop the query into an in-memory buffer and return instantly. A timer
  flushes the buffer to Postgres in **one batched write** and invalidates the affected cache keys.
- **Trending**: `recent_count` rises with activity and is faded by a periodic **decay** job, so
  short-lived spikes don't rank forever. The *same* `/suggest` endpoint switches ordering based on
  the `X-Ranking-Mode` header (default from `RANKING_MODE`).

---

## Why each major choice (viva-ready)

- **Why PostgreSQL?** The data is structured (`query, count`) and never edited, with simple
  updates and durability — the textbook fit for SQL. Google/Facebook run SQL as a primary store too.
- **Why Redis?** Suggestions are read ~10× more than writes; an in-memory KV store serves
  `prefix → top-10` in well under a millisecond and takes the read load off Postgres.
- **Why consistent hashing (not `hash % N`)?** Plain modulo remaps almost every key when a node is
  added/removed; the ring (with virtual nodes) moves only ~1/N keys and spreads load evenly.
- **Why the same `/suggest` for both modes?** The ranking is an internal concern; switching it via
  a header (or `RANKING_MODE`) keeps the API contract and response shape stable.
- **Why batch writes?** At scale every search is a write; buffering + aggregating turns thousands of
  writes into one, protecting the database. (Trade-off: a crash loses the unflushed buffer — fine for
  approximate popularity counts; a graceful shutdown flushes first.)
- **Why is `recent_count` runtime data?** It reflects *current* activity, which only exists while the
  app runs; seeding it from a file would bake in stale "recency".
- **How does cache invalidation work?** TTL expiry as a backstop, plus we delete a changed query's
  cached prefixes right after each batch flush so suggestions refresh.
- **Why Docker?** It packages Postgres + 3 Redis nodes + backend + frontend so the whole system runs
  identically on any machine with one command — no "works on my machine".

See [DESIGN.md](DESIGN.md) for the full reasoning and the trending viva checklist, and
[API.md](API.md) for the endpoint reference.

## Project layout

```
typeahead/
  docker-compose.yml  .env.example
  data/query_count.csv
  backend/   Express API (src/{cache,db,jobs,services,controllers,routes,utils}), scripts/ingest.js
  frontend/  React + Vite (src/components/*), nginx.conf
```

## Dataset credit

A real search-query frequency dataset (`query,count`, 150k rows).
