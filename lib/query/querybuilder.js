const QueryBuilder = require('knex/lib/query/querybuilder');

module.exports = (client) => {
    return class QueryBuilder_ClickHouse extends QueryBuilder {
        // Exemplo: adicionar suporte a FINAL
        final() {
            this._single.final = true;
            return this;
        }

        // Exemplo: SAMPLE clause
        sample(sampleSize) {
            this._single.sample = sampleSize;
            return this;
        }

        // Sobrescreve para lidar com FINAL no SELECT
        _compile() {
            let sql = super._compile();
            if (this._single.final) {
                // Insere FINAL após o nome da tabela (simplificação)
                sql = sql.replace(/(FROM\s+)(`?\w+`?)/i, `$1$2 FINAL`);
            }
            return sql;
        }
    };
};