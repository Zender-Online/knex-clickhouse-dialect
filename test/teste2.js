/**
 * test4.js — Testa o caminho applyColumns (pivot real)
 * Atualizado para processResponse retornando array direto (sem .rows)
 */

const dialect = require('../lib');
const { createTestKnex } = require('./connection');

const db = createTestKnex(dialect, { debug: false });

const SCHEMA = 'ateg';
const TABLE  = 'monitoramento';
const STAGE  = { stageTable: TABLE, relations: [] };

async function applyColumns(query, res, config, where) {
    if (!config.columns || config.columns.length === 0) return;

    for (const colItem of config.columns) {
        const lcol        = colItem.field;
        const qualified   = `"${lcol.table}"."${lcol.attribute}"`;
        const forDistinct = `distinct(${qualified})`;
        const forGroupBy  = qualified;

        const queryDistinct = db
            .withSchema(SCHEMA)
            .table(`${TABLE} AS ${TABLE}`)
            .whereRaw(where || '1=1')
            .select(db.raw(`${forDistinct} as "dvalue"`));

        if (lcol.sort && lcol.sort !== 'CUSTOM' && lcol.sort !== '') {
            queryDistinct.orderByRaw(`${forGroupBy} ${lcol.sort}`);
        }

        console.log(`\n📋 queryDistinct SQL: ${queryDistinct.toSQL().sql}`);

        // array direto — sem .rows
        const distinctValues = await queryDistinct;
        console.log(`   → ${distinctValues.length} valores distintos:`, distinctValues.map(r => r.dvalue));

        for (const fn of (config.functions || [])) {
            if (fn.type === 'math-expression') continue;
            const lfunction = fn.field;
            const funcName  = (lfunction.func || 'count').toUpperCase();
            const distinct  = lfunction.distinct ? 'DISTINCT ' : '';
            const qualFunc  = `"${lfunction.table}"."${lfunction.attribute}"`;
            const key       = lfunction.funcInstanceKey ? `_${lfunction.funcInstanceKey}` : '';
            const baseField = lfunction.distinct
                ? `${lfunction.func}-distinct-${lfunction.attribute}${key}`
                : `${lfunction.func}-${lfunction.attribute}${key}`;

            for (const row of distinctValues) {
                const dvalue        = row.dvalue;
                const dvalueEscaped = String(dvalue ?? '').replace(/'/g, "''");
                const arrayFilter   = ['1=1', `${forGroupBy} = '${dvalueEscaped}'`];
                const funcExpr      = `${funcName}(${distinct}${qualFunc})`;
                const filterSql     = `FILTER( WHERE ${arrayFilter.join(' AND ')} )`;
                const fieldName     = `${baseField}(${dvalue})`;

                query.select(db.raw(`${funcExpr} ${filterSql} as "${fieldName}"`));
                res.fields.push({ agg: true, accessorKey: fieldName, header: `${lfunction.comment || baseField} (${dvalue})`, mapped_type: lfunction.mapped_type });
                res.series.push({ id: fieldName, name: `${lfunction.comment || baseField} (${dvalue})` });
            }
        }
    }
}

function applyRows(query, res, config) {
    if (!config.rows || config.rows.length === 0) return;
    for (const row of config.rows) {
        const f          = row.field;
        const qualified  = `"${f.table}"."${f.attribute}"`;
        query.select(db.raw(`${qualified} as "${f.attribute}"`));
        if (config.functions && config.functions.length > 0) query.groupByRaw(qualified);
        if (f.sort && f.sort !== '') query.orderByRaw(`${qualified} ${f.sort}`);
        res.fields.push({ agg: false, accessorKey: f.attribute, header: f.comment || f.attribute, mapped_type: f.mapped_type });
    }
}

function applyFilters(query, config) {
    if (!config.filters || config.filters.length === 0) return '';
    let where = '';
    for (const filter of config.filters) {
        const f = filter.field;
        if (!f.filter || f.filter.value === '' || f.filter.value == null) continue;
        const col  = `"${f.table}"."${f.attribute}"`;
        const cond = `${col} ${f.filter.condition} '${f.filter.value}'`;
        where = where ? `${where} AND ${cond}` : cond;
    }
    if (where) query.whereRaw(where);
    return where;
}

async function buildReportQueryWithPivot(config) {
    const res = { data: [], groupBY: [], fields: [], series: [] };
    const tableSpec = {};
    tableSpec[STAGE.stageTable] = `${SCHEMA}.${TABLE}`;
    const query = db(tableSpec);
    applyRows(query, res, config);
    const where = applyFilters(query, config);
    await applyColumns(query, res, config, where);
    return { res, query };
}

async function runTest(label, config) {
    console.log(`\n${'═'.repeat(70)}`);
    console.log(`▶ ${label}`);
    console.log('═'.repeat(70));

    try {
        const { res, query } = await buildReportQueryWithPivot(config);
        console.log(`\n📋 SQL final:\n${query.toSQL().sql}\n`);

        const paginatedQuery = db.from(query.clone().as('_p')).select('*').limit(5).offset(0);
        const countQuery     = db.count('* as total').from(query.clone().as('_cnt'));

        // array direto — sem .rows
        const [data, countResult] = await Promise.all([paginatedQuery, countQuery]);
        const total = Number(countResult[0]?.total ?? 0);

        console.log(`✅ ${label}`);
        console.log(`   total linhas: ${total}`);
        console.log(`   fields (${res.fields.length}):`, res.fields.map(f => f.accessorKey));
        console.log(`   amostra (${data.length} linhas):`);
        data.slice(0, 3).forEach(r => console.log('  ', JSON.stringify(r)));

    } catch (e) {
        console.error(`❌ ${label}:`, e.message);
        console.error(e.stack);
    }
}

async function main() {
    console.log('🚀 Testes pivot (applyColumns) — ateg.monitoramento\n');

    await runTest('Pivot uf × COUNT(is_dev) — sem filtro', {
        rows: [{ field: { table: TABLE, attribute: 'categoria', mapped_type: 'varchar', comment: 'Categoria', sort: 'ASC' } }],
        columns: [{ field: { table: TABLE, attribute: 'uf', mapped_type: 'varchar', comment: 'UF', sort: 'ASC' } }],
        filters: [],
        functions: [{ field: { table: TABLE, attribute: 'is_dev', mapped_type: 'integer', comment: 'Count', func: 'count', filters: [], distinct: false, funcInstanceKey: 'k1' } }]
    });

    await runTest('Pivot env × COUNT — com filtro data_particao', {
        rows: [{ field: { table: TABLE, attribute: 'categoria', mapped_type: 'varchar', comment: 'Categoria', sort: 'ASC' } }],
        columns: [{ field: { table: TABLE, attribute: 'env', mapped_type: 'varchar', comment: 'Ambiente', sort: 'ASC' } }],
        filters: [{ field: { table: TABLE, attribute: 'data_particao', mapped_type: 'date', comment: 'Partição', filter: { operator: 'AND', condition: '>=', value: '2026-01-01' } } }],
        functions: [{ field: { table: TABLE, attribute: 'is_dev', mapped_type: 'integer', comment: 'Total', func: 'count', filters: [], distinct: false, funcInstanceKey: 'k2' } }]
    });

    await runTest('Pivot uf × COUNT — sem rows (totalizador)', {
        rows: [],
        columns: [{ field: { table: TABLE, attribute: 'uf', mapped_type: 'varchar', comment: 'UF', sort: 'ASC' } }],
        filters: [],
        functions: [{ field: { table: TABLE, attribute: 'is_dev', mapped_type: 'integer', comment: 'Count', func: 'count', filters: [], distinct: false, funcInstanceKey: 'k3' } }]
    });

    await db.destroy();
    console.log('\n✅ Fim dos testes pivot');
}

main().catch(e => { console.error('FATAL:', e); process.exit(1); });