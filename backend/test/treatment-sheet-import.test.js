const test = require('node:test');
const assert = require('node:assert/strict');
const { importTreatmentSheet } = require('../src/config/treatment-sheet-import');

const source = JSON.stringify({ target:'fixture', tariff:200, rows:[[1,'Consulta','General',30],[2,'Restauración X','General',30],[3,'Ambiguo','General',30]] });
function fixture(fail = false) {
    const state = { rows:[{ id_tratamiento:1, nombre:' consulta ', precio_venta:700 },{ id_tratamiento:2,nombre:'Ambiguo' },{ id_tratamiento:3,nombre:'Ambíguo' }], statements:[], commits:0, rollbacks:0, releases:0 };
    const c = { beginTransaction:async () => {}, commit:async () => {state.commits++}, rollback:async () => {state.rollbacks++}, release:() => {state.releases++},
        query:async (sql, binds) => {
            state.statements.push([sql,binds]);
            if (sql.includes('GET_LOCK')) return [[{ acquired:1 }]];
            if (sql.includes('FOR UPDATE')) return [state.rows];
            if (sql.includes('INSERT INTO')) {
                if (fail) throw new Error('fallo simulado');
                state.rows.push({ id_tratamiento:4, nombre:binds[0], precio_venta:0 });
            }
            return [[]];
        } };
    return [ { getConnection:async () => c }, state ];
}
test('preserva precio existente, no duplica nombres y separa coincidencias ambiguas', async () => {
    const [pool,s] = fixture();
    assert.deepEqual(await importTreatmentSheet(pool,source,'fixture'), {inserted:1,matched:1,ambiguous:1,sourceRows:3});
    const update = s.statements.find(([sql]) => /UPDATE catalogo_tratamientos/.test(sql));
    assert.doesNotMatch(update[0], /precio_venta\s*=/);
    assert.deepEqual(update[1], [1,30,200,1]);
    assert.equal(s.rows[0].precio_venta,700);
    assert.deepEqual(await importTreatmentSheet(pool,source,'fixture'), {inserted:0,matched:2,ambiguous:1,sourceRows:3});
    assert.equal(s.commits,2);
    assert.equal(s.releases,2);
});
test('no escribe si el destino no coincide o si el archivo repite registros', async () => {
    const [pool,s] = fixture();
    await assert.rejects(importTreatmentSheet(pool,source,'otra'),/Destino/);
    const payload=JSON.parse(source); payload.rows.push([4,'Consulta','General',30]);
    await assert.rejects(importTreatmentSheet(pool,JSON.stringify(payload),'fixture'),/repetida/);
    assert.equal(s.statements.length,0);
});
test('revierte la transacción ante un error de escritura', async () => {
    const [pool,s] = fixture(true);
    await assert.rejects(importTreatmentSheet(pool,source,'fixture'),/fallo simulado/);
    assert.equal(s.commits,0);
    assert.equal(s.rollbacks,1);
    assert.equal(s.releases,1);
});
