const QueryCompiler = require('knex/lib/query/querycompiler');

class QueryCompiler_ClickHouse extends QueryCompiler {

    // Deixa o base montar o SELECT completo via components[].
    // Só precisamos garantir que aggregate, tableName e wrap usem backticks —
    // o que já é garantido pelo wrapIdentifierImpl no client e pelo formatter.

    // Sobrescreve aggregate para gerar alias com backtick corretamente
    _aggregate(stmt, { aliasSeparator = ' as ' } = {}) {
        const method = stmt.method.toUpperCase();
        const distinct = stmt.aggregateDistinct ? 'DISTINCT ' : '';
        let value = stmt.value;
        let alias = null;

        // Extrai alias se "col as alias"
        if (typeof value === 'string') {
            const m = value.match(/^(.+?)\s+as\s+(.+)$/i);
            if (m) {
                value = m[1].trim();
                alias = m[2].trim();
            }
        }

        // Não wrapa * ou expressões com parênteses
        const colExpr = (value === '*' || (typeof value === 'string' && value.includes('(')))
            ? value
            : this.formatter.wrap(value);

        const agg = `${method}(${distinct}${colExpr})`;
        return [alias ? `${agg}${aliasSeparator}${this.formatter.wrap(alias)}` : agg];
    }

    // Raw dentro de where/having: value é um objeto Raw { sql, bindings }
    whereRaw(stmt) {
        return this.client._formatSQL(stmt.value.sql, stmt.value.bindings);
    }

    havingRaw(stmt) {
        return this.client._formatSQL(stmt.value.sql, stmt.value.bindings);
    }

    // Stubs para operações não suportadas
    insert() { throw new Error('INSERT not supported - use raw queries'); }
    update() { throw new Error('UPDATE not supported - use raw queries'); }
    delete() { throw new Error('DELETE not supported - use raw queries'); }
}

module.exports = QueryCompiler_ClickHouse;