const ColumnBuilder = require('knex/lib/schema/columnbuilder');

class ColumnBuilder_ClickHouse extends ColumnBuilder {
    // Exemplo: tipo LowCardinality
    lowCardinality() {
        this._type = `LowCardinality(${this._type})`;
        return this;
    }
}

module.exports = ColumnBuilder_ClickHouse;