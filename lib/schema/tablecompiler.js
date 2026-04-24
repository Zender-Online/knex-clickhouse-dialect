/**
 * TableCompiler para ClickHouse
 */

const TableCompiler = require('knex/lib/schema/tablecompiler');

class TableCompiler_ClickHouse extends TableCompiler {
    constructor(client, tableBuilder) {
        super(client, tableBuilder);
        this._engine = 'MergeTree()';
        this._orderBy = null;
        this._partitionBy = null;
    }

    engine(engine) {
        this._engine = engine;
        this.tableBuilder._engine = engine;
    }

    orderBy(columns) {
        const cols = Array.isArray(columns) ? columns : [columns];
        this._orderBy = cols.join(', ');
        this.tableBuilder._orderBy = this._orderBy;
    }

    partitionBy(expression) {
        this._partitionBy = expression;
        this.tableBuilder._partitionBy = expression;
    }

    primary(columns) {
        const cols = Array.isArray(columns) ? columns : [columns];
        this.orderBy(cols);
    }

    foreign() {
        this.client.logger.warn('ClickHouse does not support foreign keys. Ignoring.');
    }

    unique() {
        this.client.logger.warn('ClickHouse does not enforce uniqueness. Ignoring.');
    }

    timestamps() {
        this._addTimestamp('created_at');
        this._addTimestamp('updated_at');
    }

    _addTimestamp(columnName) {
        this.pushQuery(`${this.formatter.wrap(columnName)} DateTime DEFAULT now()`);
    }

    specificType(column, type) {
        this.pushQuery(`${this.formatter.wrap(column)} ${type}`);
    }
}

module.exports = TableCompiler_ClickHouse;