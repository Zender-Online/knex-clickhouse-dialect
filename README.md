# knex-clickhouse-dialect

A [Knex.js](https://knexjs.org/) dialect for [ClickHouse](https://clickhouse.com/) that talks to the server over **HTTP** using the official [`@clickhouse/client`](https://github.com/ClickHouse/clickhouse-js) driver. It lets you build and run read-oriented SQL (primarily `SELECT` and `SELECT`-shaped `raw` queries) with Knex’s query builder while results are read as `JSONEachRow`.

## Why

- Use Knex’s familiar API (`.select()`, `.where()`, `.orderBy()`, joins, `raw` fragments, subqueries) against ClickHouse.
- No native binary protocol: the client uses the **HTTP** interface, which is easy to run behind load balancers and common in serverless or container setups.
- Identifier quoting follows ClickHouse’s **backtick** style via a custom client and formatter.

## Installation

```bash
npm install knex-clickhouse-dialect
```

`knex` is a **peer dependency**; install a compatible version in your app (e.g. `^2.5.1`).

```bash
npm install knex@^2.5.1
```

## Quick start

```js
const knex = require('knex');
const ClickHouseClient = require('knex-clickhouse-dialect');

const db = knex({
  client: ClickHouseClient,
  connection: {
    url: 'http://127.0.0.1:8123',
    username: 'default',
    password: '',
    database: 'default',
  },
});

async function main() {
  const rows = await db('my_table')
    .select('id', 'name')
    .where('active', 1)
    .limit(10);
  console.log(rows);
  await db.destroy();
}

main();
```

You can also pass a **connection URL string**; the dialect parses it into `url`, `username`, `password`, and `database` (the path after the host is the database name, e.g. `http://user:pass@host:8123/mydb`).

## Features

- **Query execution** through `@clickhouse/client` with `JSONEachRow` and response normalization to a plain array of rows.
- **Binding interpolation** for `?` and `$1`-style placeholders in the compiled SQL (used by Knex for bound parameters).
- **ClickHouse-oriented formatter** (e.g. `parameter()` escaping, identifier wrapping) aligned with the HTTP client.
- **Debug mode**: set `debug: true` in the Knex config to log the final SQL to the console.

## Limitations (current design)

- **DML in the query compiler** (`insert`, `update`, `delete` through the high-level API) is **not implemented**; the compiler throws and directs you to use `raw` SQL if you need those operations.
- **Schema APIs** (migrations, `createTable`, `hasTable`, etc.) are **not implemented**; use raw queries or external tools.
- The package is **published as `lib/` only** (`"files": ["lib/"]`); integration scripts under `test/` are for local development, not the published bundle.

## Development and integration tests

The `test/` folder contains hand-written scripts that run queries against a real ClickHouse instance. They expect credentials in the environment, optionally loaded from `test/.env` via [dotenv](https://github.com/motdotla/dotenv).

| Variable | Required | Description |
|----------|----------|-------------|
| `CLICKHOUSE_URL` | yes | Base URL, e.g. `http://127.0.0.1:8123` |
| `CLICKHOUSE_USER` or `CLICKHOUSE_USERNAME` | no | Default `default` |
| `CLICKHOUSE_PASSWORD` | no | Default empty |
| `CLICKHOUSE_DATABASE` | no | Default `default` |

Copy `test/.env.example` to `test/.env` and adjust values, then run e.g. `node test/test.js` or `node test/teste2.js`.

## License

MIT
