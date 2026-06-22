// A single shared Postgres connection pool for the whole app.
const { Pool } = require('pg');
const config = require('../config');

const pool = new Pool({ connectionString: config.databaseUrl });

module.exports = pool;
