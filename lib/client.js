const Client = require('knex/lib/client');
const { createClient } = require('@clickhouse/client');

const QueryCompiler_ClickHouse = require('./query/querycompiler');
const Formatter_ClickHouse = require('./query/formatter');
const SchemaCompiler_ClickHouse = require('./schema/schema');

class Client_ClickHouse extends Client {
    constructor(config) {
        super(config);
        this._chClient = null;
    }

    // Knex chama isso no construtor e espera que _driver() exista.
    // Como não usamos driver nativo, sobrescrevemos para não fazer nada.
    initializeDriver() {}

    // Knex também chama isso — pool não é necessário aqui.
    initializePool() {}

    _initClient() {
        if (this._chClient) return this._chClient;

        let conn = this.config.connection;
        if (typeof conn === 'function') conn = conn();
        if (typeof conn === 'string') {
            const url = new URL(conn);
            conn = {
              url: url.origin,
              username: url.username || 'default',
              password: url.password || '',
              database: url.pathname.slice(1) || 'default',
            };
        }

        const {
            url,
            username,
            password,
            database,
            request_timeout = 30000,
            compression = { response: true, request: true },
            clickhouse_settings,
            keep_alive,
            application,
            http_headers,
            tls,
            ...rest
        } = conn;

        this._chClient = createClient({
            url,
            username,
            password,
            database,
            request_timeout,
            compression,
            ...(clickhouse_settings && { clickhouse_settings }),
            ...(keep_alive && { keep_alive }),
            ...(application && { application }),
            ...(http_headers && { http_headers }),
            ...(tls && { tls }),
            ...rest,
        });

        return this._chClient;
      }

    acquireConnection() {
        return Promise.resolve(this._initClient());
    }

    releaseConnection() {
        return Promise.resolve();
    }

    acquireRawConnection() {
        return Promise.resolve(this._initClient());
    }

    destroyRawConnection() {
        return Promise.resolve();
    }

    _query(connection, obj) {
        if (!obj.sql) throw new Error('The query is empty');
        const formatted = this._formatSQL(obj.sql, obj.bindings);
        if (this.config.debug) console.log('[ClickHouse]', formatted);

        return connection
            .query({ query: formatted, format: 'JSONEachRow' })
            .then(rs => rs.json())
            .then(rows => {
                obj.response = rows;
                return obj;
            });
    }

    processResponse(obj, runner) {
        if (obj.output) return obj.output.call(runner, obj.response);
        return Array.isArray(obj.response) ? obj.response : [];
    }

    _formatSQL(sql, bindings) {
        if (!bindings?.length) return sql;
        let idx = 0;
        return sql.replace(/\?|\$\d+/g, match => {
            const val = bindings[match === '?' ? idx++ : parseInt(match.slice(1)) - 1];
            return this._escapeValue(val);
        });
    }

    _escapeValue(value) {
        if (value === null || value === undefined) return 'NULL';
        if (typeof value === 'boolean') return value ? '1' : '0';
        if (typeof value === 'number') return String(value);
        if (value instanceof Date) return `'${value.toISOString().slice(0, 19).replace('T', ' ')}'`;
        if (typeof value === 'string') return `'${value.replace(/'/g, "''")}'`;
        if (Array.isArray(value)) return `[${value.map(v => this._escapeValue(v)).join(', ')}]`;
        if (typeof value === 'object') return `'${JSON.stringify(value).replace(/'/g, "''")}'`;
        return String(value);
    }

    wrapIdentifierImpl(value) {
        if (value === '*') return value;
        if (value.includes('.')) {
            return value.split('.').map(part => `\`${part.replace(/`/g, '``')}\``).join('.');
        }
        return `\`${value.replace(/`/g, '``')}\``;
    }

    queryCompiler(builder, formatter) {
        return new QueryCompiler_ClickHouse(this, builder, formatter);
    }
    schemaCompiler(builder) {
        return new SchemaCompiler_ClickHouse(this, builder);
    }
    formatter(builder) {
        return new Formatter_ClickHouse(this, builder);
    }

    async destroy() {
        if (this._chClient) {
            await this._chClient.close();
            this._chClient = null;
        }
    }
}

Object.assign(Client_ClickHouse.prototype, {
    dialect: 'clickhouse',
    driverName: 'clickhouse'
});

module.exports = Client_ClickHouse;
