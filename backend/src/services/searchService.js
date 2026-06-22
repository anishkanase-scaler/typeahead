// The WRITE path: record the search into the batch buffer and return immediately.
// We do NOT touch Postgres here — that is what keeps search submission fast.
const batchWriter = require('../jobs/batchWriter');
const metrics = require('../utils/metrics');
const { normalize } = require('../utils/normalize');

function submit(rawQuery) {
  const t0 = process.hrtime.bigint();
  const query = normalize(rawQuery);

  if (query) {
    metrics.recordSearch();
    batchWriter.enqueue(query); // buffered; flushed to Postgres later in one batch
  }

  metrics.recordLatency('search', Number(process.hrtime.bigint() - t0) / 1e6);
  return { message: 'Searched' }; // the dummy response the assignment asks for
}

module.exports = { submit };
