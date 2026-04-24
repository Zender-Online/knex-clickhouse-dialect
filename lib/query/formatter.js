const Formatter = require('knex/lib/formatter');

class Formatter_ClickHouse extends Formatter {

    wrap(value) {
        // Subquery ou objeto Knex — delega para o pai
        if (value && typeof value === 'object') {
            if (typeof value.toSQL === 'function') {
                const { sql, bindings } = value.toSQL();
                const alias = value._single?.as || value.as;
                const subSql = this.client._formatSQL(sql, bindings);
                return alias ? `(${subSql}) AS \`${alias}\`` : `(${subSql})`;
            }
            return super.wrap(value);
        }

        if (typeof value !== 'string') return String(value);
        if (value === '*') return value;
        if (value.startsWith('`') && value.endsWith('`')) return value;

        if (value.includes('.')) {
            return value.split('.').map(part => {
                if (part.includes('(') && part.includes(')')) return part;
                return `\`${part.replace(/`/g, '``')}\``;
            }).join('.');
        }

        if (value.includes('(') && value.includes(')')) return value;

        return `\`${value.replace(/`/g, '``')}\``;
    }

    wrapIdentifier(value) {
        return this.wrap(value);
    }

    column(column) {
        if (typeof column === 'string') {
            if (column.includes('(') && column.includes(')')) return column;
            if (column.toLowerCase().includes(' as ')) {
                const [expr, alias] = column.split(/\s+as\s+/i);
                return `${this.column(expr)} AS ${this.wrap(alias)}`;
            }
            return this.wrap(column);
        }
        if (column && typeof column === 'object') {
            return super.column(column);
        }
        return column;
    }

    tableName(table) {
        // Subquery com .as()
        if (table && typeof table === 'object') {
            return this.wrap(table);
        }
        if (typeof table === 'string') {
            if (table.toLowerCase().includes(' as ')) {
                const [name, alias] = table.split(/\s+as\s+/i);
                return `${this.wrap(name)} AS ${this.wrap(alias)}`;
            }
            return this.wrap(table);
        }
        return super.tableName(table);
    }

    joinConditions(conditions) {
        if (!conditions || !conditions.length) return '';
        return conditions.map(cond => {
            const left = this.column(cond.left);
            const right = this.parameter(cond.right);
            return `${left} ${cond.operator} ${right}`;
        }).join(' AND ');
    }

    wheres(wheres) {
        if (!wheres || !wheres.length) return '';
        return wheres.map(where => {
            const column = this.column(where.column);
            const value = this.parameter(where.value);
            switch (where.operator) {
                case '=':   return `${column} = ${value}`;
                case '>':   return `${column} > ${value}`;
                case '<':   return `${column} < ${value}`;
                case '>=':  return `${column} >= ${value}`;
                case '<=':  return `${column} <= ${value}`;
                case '!=':
                case '<>':  return `${column} != ${value}`;
                case 'like':  return `${column} LIKE ${value}`;
                case 'ilike': return `lower(${column}) LIKE lower(${value})`;
                case 'in': {
                    const vals = Array.isArray(where.value)
                        ? where.value.map(v => this.parameter(v)).join(', ')
                        : value;
                    return `${column} IN (${vals})`;
                }
                case 'between':
                    return `${column} BETWEEN ${this.parameter(where.value[0])} AND ${this.parameter(where.value[1])}`;
                case 'is null':     return `${column} IS NULL`;
                case 'is not null': return `${column} IS NOT NULL`;
                default: return `${column} ${where.operator} ${value}`;
            }
        }).join(' AND ');
    }

    parameter(value) {
        if (value === null || value === undefined) return 'NULL';
        if (typeof value === 'boolean') return value ? '1' : '0';
        if (typeof value === 'number') return String(value);
        if (value instanceof Date) return `'${value.toISOString().slice(0, 19).replace('T', ' ')}'`;
        if (typeof value === 'string') return `'${value.replace(/'/g, "''")}'`;
        if (Array.isArray(value)) return `[${value.map(v => this.parameter(v)).join(', ')}]`;
        if (typeof value === 'object') return `'${JSON.stringify(value).replace(/'/g, "''")}'`;
        return String(value);
    }
}

module.exports = Formatter_ClickHouse;