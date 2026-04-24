const SchemaCompiler = require('knex/lib/schema/compiler');

class SchemaCompiler_ClickHouse extends SchemaCompiler {
    // Apenas stubs para compatibilidade - não usados para BI
    createTable() { throw new Error('Schema operations not supported - use raw queries'); }
    dropTable() { throw new Error('Schema operations not supported - use raw queries'); }
    hasTable() { throw new Error('Schema operations not supported - use raw queries'); }
}

module.exports = SchemaCompiler_ClickHouse;