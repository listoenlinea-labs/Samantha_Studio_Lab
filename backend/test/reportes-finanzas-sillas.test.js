'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.resolve(__dirname,'../../',p),'utf8');
test('exportación XLSX con cabeceras, números y texto literal no ejecutable',()=>{
 const {workbook}=require('../src/services/report-workbook');
 const b=workbook(['Paciente','Total'],[['=1+1',12],['Á & < >',0]]);
 assert.equal(b.readUInt32LE(0),0x04034b50);
 let i=0;const entries={};
 while(b.readUInt32LE(i)===0x04034b50){
  const size=b.readUInt32LE(i+18),nameLen=b.readUInt16LE(i+26),extra=b.readUInt16LE(i+28),name=b.toString('utf8',i+30,i+30+nameLen),start=i+30+nameLen+extra;
  entries[name]=b.toString('utf8',start,start+size);i=start+size;
 }
 assert.equal(b.readUInt32LE(i),0x02014b50);
 assert.ok(entries['[Content_Types].xml']);assert.ok(entries['xl/workbook.xml']);
 const sheet=entries['xl/worksheets/sheet1.xml'];
 assert.match(sheet,/t="inlineStr"/);assert.match(sheet,/=1\+1/);assert.doesNotMatch(sheet,/<f>/);assert.match(sheet,/<c r="B2"><v>12<\/v><\/c>/);
 assert.match(sheet,/Á &amp; &lt; &gt;/);
});
test('migración 007 automática, sillas persistentes y consultas protegidas',()=>{
 const schema=read('backend/src/config/ensure-schema.js'),route=read('backend/src/routes/clinica.routes.js'),app=read('backend/src/app.js'),report=read('backend/src/routes/reportes.routes.js'),ui=read('docs/assets/js/clinic-app.js');
 assert.match(schema,/CREATE TABLE IF NOT EXISTS ssl_finance_movements/);
 assert.match(schema,/asegurarColumna\(pool, 'citas', 'silla'/);
 assert.match(schema,/WHERE silla IS NULL AND comentario LIKE/);
 assert.match(route,/INSERT INTO citas \(id_paciente, inicio_at, fin_at, doctor, motivo, estado, comentario, silla\)/);
 assert.match(route,/SET inicio_at = \?, fin_at = \?, doctor = \?, motivo = \?, estado = \?, comentario = \?, silla = \?/);
 assert.match(route,/SELECT id FROM ssl_agenda_lock WHERE id=1 FOR UPDATE/);
 assert.match(route,/c\.comentario, c\.silla/);
 assert.match(ui,/includes\(item\.silla\)\?item\.silla:null/);
 assert.doesNotMatch(ui,/La base de datos aún no registra la silla asignada/);
 assert.ok(app.indexOf('app.use(siteAuth.guard)')<app.indexOf("app.use('/api/reportes'"));
 assert.match(report,/workbook\(def.headers,rows.map\(Object.values\)\)/);
 assert.match(report,/LIMIT 10001/);
});
test('reportes con cuatro exportaciones, gráficos y dos columnas en móvil',()=>{
 const ui=read('docs/assets/js/samantha-reportes.js'),css=read('docs/assets/css/samantha-reportes.css');
 assert.match(ui,/data-sr-export/);assert.match(ui,/formato=xlsx/);assert.match(ui,/d\.mensual/);assert.match(ui,/d\.estados/);assert.match(ui,/d\.sillas/);
 assert.match(css,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
});
