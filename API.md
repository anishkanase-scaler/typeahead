# API Reference

Base URL: `http://localhost:8080` (or same-origin via the frontend at `:3000`).
All responses are JSON. Queries/prefixes are normalised server-side (trim + lowercase).

---

### `GET /suggest?q=<prefix>`
Top-10 suggestions that start with the prefix.

- Optional header **`X-Ranking-Mode: basic | trending`** (default comes from `RANKING_MODE`).
  The **route and response shape never change** — only the ordering does.
- ≤10 results; empty / missing / too-short prefix / no matches → `"suggestions": []`.

```bash
curl "localhost:8080/suggest?q=jav"
```
```json
{
  "prefix": "jav",
  "mode": "basic",
  "source": "db",
  "suggestions": [
    { "query": "java", "count": 1200000 },
    { "query": "javascript", "count": 800000 }
  ]
}
```
`source` is `"cache"` on a Redis hit, `"db"` on a miss (then it's cached). Switch ordering:
```bash
curl -H "X-Ranking-Mode: trending" "localhost:8080/suggest?q=jav"
```

---

### `POST /search`
Submit a search. Records it into the batch buffer (no synchronous DB write).

```bash
curl -XPOST localhost:8080/search -H 'Content-Type: application/json' -d '{"query":"world cup"}'
```
```json
{ "message": "Searched" }
```
Effect: on the next flush, `world cup`'s `total_count` and `recent_count` both go up, and its
cached prefixes are invalidated so suggestions/trending reflect it.

---

### `GET /cache/debug?prefix=<prefix>`
Which Redis node owns the prefix, and is it currently cached?

```bash
curl "localhost:8080/cache/debug?prefix=jav"
```
```json
{ "prefix": "jav", "mode": "basic", "key": "suggest:basic:jav", "node": "redis-1", "hit": true }
```

---

### `GET /trending`
Top queries by recent activity (for the UI's trending section).

```json
{ "items": [ { "query": "world cup", "count": 500001, "recent": 12 } ] }
```

---

### `GET /cache/stats`
Per-node ring share and how many keys each Redis node currently holds (consistent-hashing spread).

```json
{
  "nodes": 3,
  "vnodes_per_node": 150,
  "per_node": [
    { "node": "redis-0", "vnodes": 150, "cached_keys": 41 },
    { "node": "redis-1", "vnodes": 150, "cached_keys": 38 },
    { "node": "redis-2", "vnodes": 150, "cached_keys": 44 }
  ]
}
```

---

### `GET /stats`
Performance snapshot: DB reads/writes, cache hit rate, per-endpoint latency, batch reduction.

```json
{
  "db": { "reads": 53, "writes": 3 },
  "cache": { "hits": 120, "misses": 53, "hit_rate": 69.36 },
  "searches_submitted": 600,
  "latency_ms": { "suggest": { "count": 173, "p50": 0.3, "p95": 2.1, "p99": 4.0, "max": 12.0 } },
  "batch": { "enqueued_searches": 600, "db_write_batches": 3, "currently_buffered": 0,
             "batch_size": 200, "avg_searches_per_write": 200 }
}
```

---

### Others
- `GET /batch/stats` — batch writer stats only. `POST /batch/flush` — force a flush (`{ "flushed_queries": N }`).
- `GET /health` — `{ "status": "ok", "indexed_queries": 150000 }`.
- `GET /config` — `{ "min_prefix_chars": 1, "max_suggestions": 10, "ranking_mode_default": "basic" }`.
