'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {validateStrokes,fitPaths,createService}=require('../src/services/recipe-signature');
const strokes=[[[.1,.5],[.4,.2],[.7,.6],[.9,.3]]],a={profesional:'Dra. Prueba Uno',cedula:'123456',clave:'clave-prueba-a',strokes,consent:true},b={...a,profesional:'Dr. Prueba Dos',cedula:'987654',clave:'clave-prueba-b'};
test('validación y posición segura de trazos',()=>{
 assert.deepEqual(validateStrokes(a),strokes);assert.throws(()=>validateStrokes({...a,consent:false}));assert.throws(()=>validateStrokes({...a,strokes:[[[0,0],[2,0]]]}));
 for(const [x,y] of fitPaths(strokes,{x:34,y:200,width:196,height:48}).flat()){assert.ok(x>=34&&x<=230&&y>=200&&y<=248);}
});
test('firmas aisladas por cédula, clave y sesión; no se sobrescribe otra firma',async()=>{
 const rows=new Map(),pool={query:async(sql,p)=>{if(sql.startsWith('SELECT'))return [[rows.get(p[0])].filter(Boolean)];if(sql.startsWith('INSERT')){const [cedula,profesional,trazos,clave_hash,version]=p;rows.set(cedula,{cedula,profesional,trazos,clave_hash,version});return [{}];}throw Error('unexpected SQL');}};
 const service=createService(pool),one={},two={},first=await service.register(one,a),second=await service.register(two,b);
 assert.equal((await service.active(one)).cedula,a.cedula);assert.equal((await service.active(two)).cedula,b.cedula);assert.equal(first.clave_hash,undefined);
 await assert.rejects(service.register(two,{...a,clave:b.clave}),{status:403});
 await assert.rejects(service.resolve(two,a,null,first.version),{status:403});
 assert.equal((await service.resolve(one,a,null,first.version)).cedula,a.cedula);
 await assert.rejects(service.resolve(one,a,null,second.version),{status:409});
 await assert.rejects(service.resolve(two,b,{firma_cedula:a.cedula},second.version),{status:403});
 service.lock(one);assert.equal(await service.active(one),null);await assert.rejects(service.resolve(one,a,null,null),{status:403});
 await service.activate(one,a);assert.equal((await service.active(one)).cedula,a.cedula);
});
test('botón antes de Limpiar, modal táctil y PDF del servidor',()=>{
 const read=p=>fs.readFileSync(path.resolve(__dirname,'../..',p),'utf8'),js=read('docs/assets/js/patient-prescriptions.js');
 assert.match(js,/data-rx-signature-open[\s\S]*?Registrar firma<\/button><button type="button" data-rx-clear/);
 assert.match(js,/onpointerdown/);assert.match(read('docs/assets/css/samantha-recipes.css'),/touch-action:none/);
 assert.match(read('backend/src/routes/recetas.routes.js'),/signing\.resolve/);assert.match(read('backend/src/services/recipe-document.js'),/fitPaths\(firma\.strokes/);
});
