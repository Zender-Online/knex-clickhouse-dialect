/**
 * test3.js — Replica exata do payload real do frontend
 * mapeado para ateg.monitoramento
 *
 * Payload original usa: schema=sgi, table=vw_dgp_data_projeto
 * Aqui:                 schema=ateg, table=monitoramento
 *
 * Campos equivalentes:
 *   name_etapa  → categoria   (varchar, row/dimensão)
 *   id_eixo     → is_dev      (integer, function/count)
 *   year        → data_particao (date, filter/column pivot)
 */

const dialect = require('../lib');
const { createTestKnex } = require('./connection');

const db = createTestKnex(dialect, { debug: true });

// ─── Helpers ──────────────────────────────────────────────────────────────────

function buildBaseFilterConditions(field, itensOperador) {
    const arr = ['1=1'];
    if (!field.filters || field.filters.length === 0) return arr;
    for (const f of field.filters) {
        for (const cond of f.conditions) {
            const col = `"${field.table}"."${f.field}"`;
            if (cond.condition === 'NULLABLE') {
                arr.push(`${col} IS ${cond.value === 'NULL' ? 'NULL' : 'NOT NULL'}`);
            } else if (Array.isArray(cond.value)) {
                arr.push(`${col} IN (${cond.value.map(v => `'${v}'`).join(',')})`);
            } else {
                arr.push(`${col} ${cond.condition} '${cond.value}'`);
            }
        }
    }
    return arr;
}

function applyRows(query, res, config) {
    if (!config.rows || config.rows.length === 0) return [];
    const groupByRemove = [];
    for (const row of config.rows) {
        const f = row.field;
        const qualified  = `"${f.table}"."${f.attribute}"`;
        const selectExpr = `${qualified} as "${f.attribute}"`;
        groupByRemove.push(selectExpr);
        query.select(db.raw(selectExpr));
        if (config.functions && config.functions.length > 0) {
            query.groupByRaw(qualified);
        }
        if (f.sort && f.sort !== 'CUSTOM' && f.sort !== '') {
            query.orderByRaw(`${qualified} ${f.sort}`);
        }
        res.fields.push({ agg: false, accessorKey: f.attribute, header: f.comment || f.attribute, mapped_type: f.mapped_type });
    }
    return groupByRemove;
}

function applyFilters(query, config) {
    if (!config.filters || config.filters.length === 0) return '';
    let where = '';
    for (const filter of config.filters) {
        const f = filter.field;
        if (!f.filter || (f.filter.value === '' || f.filter.value == null)) continue;
        const col = `"${f.table}"."${f.attribute}"`;
        let cond;
        if (f.filter.condition === 'NULLABLE') {
            cond = `${col} IS ${f.filter.value === 'NULL' ? 'NULL' : 'NOT NULL'}`;
        } else if (f.filter.condition === '=' && !Array.isArray(f.filter.value)) {
            // mapeia '=' para '=' direto (payload real usa condition:'=' value:'2025')
            cond = `${col} = '${f.filter.value}'`;
        } else if (Array.isArray(f.filter.value)) {
            cond = `${col} IN (${f.filter.value.map(v => `'${v}'`).join(',')})`;
        } else {
            cond = `${col} ${f.filter.condition} '${f.filter.value}'`;
        }
        where = where ? `${where} ${filter.field.filter.operator || 'AND'} ${cond}` : cond;
    }
    if (where) query.whereRaw(where);
    return where;
}

function applyFunctions(query, res, config) {
    if (!config.functions || config.functions.length === 0) return;
    const ITENS_OPERADOR = { '=': 'IN', '!=': 'NOT IN' };

    for (const fn of config.functions) {
        if (fn.type === 'math-expression') continue;
        const f = fn.field;
        const funcName  = (f.func || 'count').toUpperCase();
        const distinct  = f.distinct ? 'DISTINCT ' : '';
        const qualified = `"${f.table}"."${f.attribute}"`;
        const key       = f.funcInstanceKey ? `_${f.funcInstanceKey}` : '';
        const fieldName = f.distinct
            ? `${f.func}-distinct-${f.attribute}${key}`
            : `${f.func}-${f.attribute}${key}`;

        const filterArr = buildBaseFilterConditions(f, ITENS_OPERADOR);
        const filterSql = `FILTER( WHERE ${filterArr.join(' AND ')} )`;

        const funcExpr = funcName === 'COUNT' && f.attribute === '*'
            ? `COUNT(*)`
            : `${funcName}(${distinct}${qualified})`;

        query.select(db.raw(`${funcExpr} ${filterSql} as "${fieldName}"`));

        res.fields.push({ agg: true, accessorKey: fieldName, header: f.comment || fieldName, mapped_type: f.mapped_type });
        res.series.push({ id: fieldName, name: f.comment || fieldName });

        if (f.sort && f.sort !== 'CUSTOM' && f.sort !== '') {
            query.orderByRaw(`"${fieldName}" ${f.sort}`);
        }
    }
}

async function buildReportQuery(stage, storageTable, schema, config) {
    const res = { data: [], groupBY: [], fields: [], series: [] };
    const tableSpec = {};
    tableSpec[stage.stageTable] = `${schema}.${storageTable}`;
    const query = db(tableSpec);

    applyRows(query, res, config);
    applyFilters(query, config);
    applyFunctions(query, res, config);

    const hasNoDimensions = (!config.rows || config.rows.length === 0) &&
        (!config.columns || config.columns.length === 0);
    if (hasNoDimensions) query.limit(1);
    else if (config.limitRows) query.limit(config.limitRows);

    return { res, query };
}

// ─── Payloads reais (mapeados para ateg.monitoramento) ───────────────────────

// Payload 1: rows=[categoria], functions=[COUNT(is_dev)], columns=[], filters=[]
const payload1 = {
    schema:      'ateg',
    storageTable:'monitoramento',
    stage: { stageTable: 'monitoramento', relations: [] },
    page: 1, pageSize: 10,
    config: {
        rows: [{
            field: {
                schema: 'ateg', table: 'monitoramento',
                attribute: 'categoria', mapped_type: 'varchar', comment: 'Categoria',
                sort: ''
            }
        }],
        functions: [{
            field: {
                schema: 'ateg', table: 'monitoramento',
                attribute: 'is_dev', mapped_type: 'integer', comment: 'Count Devs',
                func: 'count', filters: [], distinct: false, funcInstanceKey: 'MLh4a4Zx',
                sort: ''
            }
        }],
        columns: [],
        filters: []
    }
};

// Payload 2: igual + filter year=2026 (mapeado: data_particao='2026-01-01' a '2026-12-31')
const payload2 = {
    ...payload1,
    config: {
        ...payload1.config,
        filters: [{
            field: {
                schema: 'ateg', table: 'monitoramento',
                attribute: 'data_particao', mapped_type: 'date', comment: 'Partição',
                filter: { operator: 'AND', condition: '>=', value: '2026-01-01', value2: '', relativeN: '', relativeUnit: '' }
            }
        }]
    }
};

// Payload 3: com pivot column (como o primeiro curl com columns=[year])
// Aqui: columns=[uf] como pivot
const payload3 = {
    ...payload1,
    config: {
        ...payload1.config,
        columns: [{
            field: {
                schema: 'ateg', table: 'monitoramento',
                attribute: 'uf', mapped_type: 'varchar', comment: 'UF',
                sort: ''
            }
        }]
    }
};

// ─── Runner ───────────────────────────────────────────────────────────────────

async function runPayload(label, payload) {
    console.log(`\n${'═'.repeat(70)}`);
    console.log(`▶ ${label}`);
    console.log('═'.repeat(70));

    const { stage, storageTable, schema, config, page, pageSize } = payload;

    try {
        const { res, query } = await buildReportQuery(stage, storageTable, schema, config);

        const { sql } = query.toSQL();
        console.log('\n📋 SQL gerado:', sql);

        // Replica getPreview com paginação
        const validPage     = Math.max(1, page);
        const validPageSize = Math.min(100, Math.max(1, pageSize));

        const queryBase     = query.clone();
        const queryForCount = query.clone();

        const paginatedQuery = db
            .from(queryBase.as('_p'))
            .select('*')
            .limit(validPageSize)
            .offset((validPage - 1) * validPageSize);

        const countQuery = db.count('* as total').from(queryForCount.as('_cnt'));

        console.log('\n📋 SQL paginado:', paginatedQuery.toSQL().sql);
        console.log('📋 SQL count:  ', countQuery.toSQL().sql);

        const [data, countResult] = await Promise.all([paginatedQuery, countQuery]);

        const total = Number(countResult.rows?.[0]?.total ?? countResult?.[0]?.total ?? 0);

        console.log(`\n✅ ${label}`);
        console.log(`   rows retornados: ${data.rows?.length ?? data?.length}`);
        console.log(`   total:           ${total}`);
        console.log(`   amostra:`, (data.rows ?? data).slice(0, 2));
        console.log(`   fields:`, res.fields.map(f => f.accessorKey));

    } catch (e) {
        console.error(`❌ ${label}:`, e.message);
        console.error(e.stack);
    }
}

async function main() {
    console.log('🚀 Testes com payload real — ateg.monitoramento\n');

    await runPayload('Payload 1 — rows=[categoria] + COUNT(is_dev) sem filtro', payload1);
    await runPayload('Payload 2 — rows=[categoria] + COUNT(is_dev) + filter data_particao>=2026', payload2);
    await runPayload('Payload 3 — rows=[categoria] + COUNT(is_dev) + columns=[uf] (pivot)', payload3);

    await db.destroy();
    console.log('\n\n✅ Fim dos testes');
}

main().catch(e => { console.error('FATAL:', e); process.exit(1); });