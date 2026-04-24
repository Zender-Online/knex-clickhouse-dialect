const path = require('path');
const knex = require('knex');

try {
  require('dotenv').config({ path: path.join(__dirname, '.env') });
} catch (e) {
  if (e.code !== 'MODULE_NOT_FOUND') throw e;
}

function getClickHouseConnection() {
  const url = process.env.CLICKHOUSE_URL;
  if (!url) {
    throw new Error(
      'Defina CLICKHOUSE_URL. Opcional: CLICKHOUSE_USER, CLICKHOUSE_PASSWORD, CLICKHOUSE_DATABASE. Copie test/.env.example para test/.env'
    );
  }
  return {
    url,
    username: process.env.CLICKHOUSE_USER || process.env.CLICKHOUSE_USERNAME || 'default',
    password: process.env.CLICKHOUSE_PASSWORD || '',
    database: process.env.CLICKHOUSE_DATABASE || 'default'
  };
}

function createTestKnex(dialect, knexOptions = {}) {
  return knex({
    client: dialect,
    connection: getClickHouseConnection(),
    ...knexOptions
  });
}

module.exports = { getClickHouseConnection, createTestKnex };
