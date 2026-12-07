const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {mexicoDay,ageAt,plainBlocks,normalize,pdfOf}=require('../src/services/recipe-document');
test('fecha mexicana, cumpleaños y edad pediátrica',()=>{
 assert.equal(mexicoDay(new Date('2026-12-07T03:00:00Z')),'2026-12-06');
 assert.equal(ageAt('2000-12-07','2026-12-06'),'25 años');
 assert.equal(ageAt('2000-12-07','2026-12-07'),'26 años');
 assert.equal(ageAt('2026-11-28','2026-12-06'),'8 días');
 assert.equal(ageAt('2026-02-30','2026-12-06'),'');
});
test('conserva texto histórico, saltos y estilos permitidos; rechaza formato arbitrario',()=>{
 const blocks=plainBlocks('Primera línea\n\nSegunda línea');
 blocks[0][0]={...blocks[0][0],bold:true,italic:true,underline:true,size:17,color:'#a43860'};
 const r=normalize({blocks,diagnostico:'Caries dental'});
 assert.equal(r.texto,'Primera línea\n\nSegunda línea');
 assert.equal(r.blocks[0][0].color,'#a43860');
 assert.equal(normalize({texto:'Receta anterior'}).texto,'Receta anterior');
 assert.equal(normalize({blocks:[[{...blocks[0][0],color:'url(evil)'}]]}),null);
 assert.equal(normalize({texto:''}),null);
});
test('PDF horizontal con texto enriquecido y varias páginas',async()=>{
 const blocks=Array.from({length:100},(_,i)=>[{...plainBlocks('Línea '+i)[0][0],bold:i%2===0,size:i%2===0?14:11}]);
 const buf=await pdfOf({folio:'SSL-RX-20261206-TEST',paciente:'Paciente de prueba',edad:'25 años',fecha:'2026-12-06',diagnostico:'Caries dental',blocks,profesional:'Profesional de prueba',cedula:''});
 assert.equal(buf.subarray(0,5).toString(),'%PDF-');
 const pdf=buf.toString('latin1');assert.match(pdf,/\/Count [2-9]\d*/);assert.match(pdf,/\/MediaBox \[0 0 595\.28 419\.53\]/);
});
test('edición actualiza folio existente, nombre fijo, edad y fecha de solo lectura',()=>{
 const read=p=>fs.readFileSync(path.resolve(__dirname,'../..',p),'utf8');
 const routes=read('backend/src/routes/recetas.routes.js'),ui=read('docs/assets/js/patient-prescriptions.js'),schema=read('backend/src/config/ensure-schema.js');
 assert.match(routes,/WHERE id_receta=\? AND version=\?/);
 assert.match(routes,/paciente:previous\?previous\.paciente:p\.paciente/);
 assert.match(routes,/router\.post\('\/:id\/preview'/);
 assert.match(ui,/data-rx-date type="date" readonly/);assert.match(ui,/data-rx-age readonly/);assert.match(ui,/data-rx-name readonly/);
 assert.match(ui,/data-action="edit"/);assert.match(ui,/data-action="print"/);assert.match(ui,/class="ssl-rx-trash"/);
 assert.match(schema,/asegurarColumna\(pool,'recetas_clinicas','formato_json'/);
 assert.match(read('docs/recetas.html'),/patient-prescriptions\.js/);assert.match(read('docs/historial-paciente.html'),/patient-prescriptions\.js/);
});
