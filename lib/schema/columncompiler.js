/**
 * ColumnCompiler para ClickHouse
 */

const ColumnCompiler = require('knex/lib/schema/columncompiler');

class ColumnCompiler_ClickHouse extends ColumnCompiler {
    constructor(client, tableCompiler, columnBuilder) {
        super(client, tableCompiler, columnBuilder);
        this.modified = columnBuilder._modifiers || {};
    }

    increments() {
        return 'UInt32';
    }

    bigincrements() {
        return 'UInt64';
    }

    integer() {
        return 'Int32';
    }

    bigInteger() {
        return 'Int64';
    }

    tinyint() {
        return 'Int8';
    }

    smallint() {
        return 'Int16';
    }

    decimal(precision = 10, scale = 0) {
        return `Decimal(${precision}, ${scale})`;
    }

    float(precision) {
        return precision && precision <= 32 ? 'Float32' : 'Float64';
    }

    double() {
        return 'Float64';
    }

    string() {
        return 'String';
    }

    text() {
        return 'String';
    }

    date() {
        return 'Date';
    }

    datetime() {
        return 'DateTime';
    }

    timestamp() {
        return 'DateTime64(3)';
    }

    boolean() {
        return 'UInt8';
    }

    json() {
        return 'String';
    }

    uuid() {
        return 'UUID';
    }

    enu(allowed) {
        return `Enum(${allowed.map(v => `'${v}'`).join(', ')})`;
    }

    nullable() {
        return this;
    }

    notNullable() {
        return this;
    }

    defaultTo(value) {
        if (value === null) {
            this.modified.defaultTo = 'NULL';
        } else if (typeof value === 'string') {
            this.modified.defaultTo = `'${value.replace(/'/g, "''")}'`;
        } else if (typeof value === 'boolean') {
            this.modified.defaultTo = value ? '1' : '0';
        } else {
            this.modified.defaultTo = value;
        }
        return this;
    }

    getColumnType() {
        let type = this.type;

        if (this.modified.defaultTo !== undefined) {
            type += ` DEFAULT ${this.modified.defaultTo}`;
        }

        return type;
    }
}

module.exports = ColumnCompiler_ClickHouse;