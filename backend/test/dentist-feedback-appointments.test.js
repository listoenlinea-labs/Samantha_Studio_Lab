'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=file=>fs.readFileSync(path.resolve(__dirname,'../../',file),'utf8');

test('la cita ofrece las clasificaciones de paciente solicitadas',()=>{
 const ui=read('docs/assets/js/clinic-app.js');
 for(const label of ['Px no cooperador','Px de camita','Px de TA','Px Síndrome de Down','Paciente cooperador'])assert.match(ui,new RegExp(label));
 assert.doesNotMatch(ui,/Camitas requiere la Silla A|sólo camitas|No admite camitas/);
});

test('las unidades se muestran por número y conservan códigos compatibles',()=>{
 const ui=read('docs/assets/js/clinic-app.js'),reports=read('docs/assets/js/samantha-reportes.js');
 assert.match(ui,/A: 'Unidad 1', B: 'Unidad 2', C: 'Unidad 3'/);
 assert.match(reports,/\['A','Unidad 1'\].*\['B','Unidad 2'\].*\['C','Unidad 3'\]/);
});

test('el formulario clínico explica y aplica PNG o PDF según el estudio',()=>{
 const media=read('docs/assets/js/patient-media.js');
 assert.match(media,/Radiografía periapical · PNG/);
 assert.match(media,/Panorámica · PDF/);
 assert.match(media,/Lateral de cráneo · PDF/);
 assert.match(media,/tipoEstudio/);
});
