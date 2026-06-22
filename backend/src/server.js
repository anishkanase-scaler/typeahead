// App entry point: create schema, seed if empty, start background jobs, serve the API.
const express = require('express');
const cors = require('cors');

const config = require('./config');
const routes = require('./routes');
const db = require('./db/queries');
const cache = require('./cache/cache');
const batchWriter = require('./jobs/batchWriter');
const decayJob = require('./jobs/decayJob');
const { ingest } = require('../scripts/ingest');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Postgres may not be ready the instant the backend starts (docker), so retry briefly.
async function ensureSchemaWithRetry(retries = 15) {
  for (let i = 0; i < retries; i++) {
    try {
      await db.ensureSchema();
      return;
    } catch (err) {
      console.log(`[db] not ready yet (${err.code || err.message}); retry ${i + 1}/${retries}`);
      await sleep(2000);
    }
  }
  throw new Error('Postgres not reachable after retries');
}

async function start() {
  await ensureSchemaWithRetry();

  const existing = await db.count();
  if (existing === 0) {
    console.log('[seed] queries table is empty -> ingesting dataset...');
    await ingest();
  } else {
    console.log(`[seed] ${existing} queries already present; skipping ingest.`);
  }

  batchWriter.start();
  decayJob.start();

  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use(routes);

  const server = app.listen(config.port, () => {
    console.log(`Typeahead backend listening on :${config.port}`);
  });

  // Graceful shutdown: flush buffered searches so we don't lose them.
  async function shutdown() {
    console.log('Shutting down: flushing batch buffer...');
    await batchWriter.stop();
    decayJob.stop();
    await cache.quit();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000); // hard stop fallback
  }
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

start().catch((err) => {
  console.error('Startup failed:', err);
  process.exit(1);
});
