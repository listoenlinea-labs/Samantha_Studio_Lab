const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {whereFor,patientName}=require('../src/services/recipe-history-query');
test('historial sin búsqueda no compara cadenas ni necesita parámetros de texto',()=>{
 const q=whereFor('',null);assert.doesNotMatch(q.where,/WHERE|LOCATE/);assert.deepEqual(q.params,[]);
 const p=whereFor('',17);assert.match(p.where,/WHERE r.id_paciente=\?$/);assert.deepEqual(p.params,[17]);
});
test('historial por nombre/folio/diagnóstico usa collation común y parámetros, incluso en expediente',()=>{
 const q=whereFor("José'_%",17);assert.equal((q.where.match(/\?/g)||[]).length,5);
 assert.deepEqual(q.params,[17,"José'_%","José'_%","José'_%","José'_%"]);
 assert.doesNotMatch(q.where,/José/);assert.equal((q.where.match(/LOCATE\(/g)||[]).length,4);
 for(const col of ['r.paciente_nombre','p.nombres','p.apellido_paterno','p.apellido_materno'])assert.ok(patientName.includes('CONVERT('+col+' USING utf8mb4) COLLATE utf8mb4_unicode_ci'));
});
test('composición de recetas sin hero ni ancho máximo, botones superiores y un único buscador de paciente',()=>{
 const read=p=>fs.readFileSync(path.resolve(__dirname,'../..',p),'utf8');
 const ui=read('docs/assets/js/patient-prescriptions.js'),css=read('docs/assets/css/samantha-recipes.css'),app=read('docs/assets/js/clinic-app.js');
 const render=app.slice(app.indexOf('function renderRecipes()'),app.indexOf('const renderers ='));
 assert.doesNotMatch(render,/ssl-recipes-intro/);
 assert.match(css,/max-width:none!important/);
 assert.match(css,/clamp\(235px,23%,325px\)/);
 assert.match(css,/grid-template-columns:minmax\(0,1fr\) minmax\(0,1\.15fr\)/);
 assert.match(ui,/form="ssl-new-form"/);assert.match(ui,/data-rx-search role="combobox"/);
 assert.doesNotMatch(ui,/data-rx-patient required/);
 assert.match(ui,/data-rx-date type="date" readonly/);assert.match(ui,/data-rx-age readonly/);
 assert.match(ui,/data-rx-dx-toggle/);assert.match(ui,/retry\.textContent='Reintentar'/);
});
