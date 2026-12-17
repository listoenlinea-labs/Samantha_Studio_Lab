'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const template=require('../src/services/reminder-email-template');

test('normalizes optional clinic contact and rejects arbitrary map destinations',()=>{
 assert.equal(template.contactPhone('+52 (33) 1234 5678'),'523312345678');
 assert.equal(template.contactPhone('12345'),'');
 assert.equal(template.mapsUrl('https://maps.app.goo.gl/fixture'),'https://maps.app.goo.gl/fixture');
 assert.equal(template.mapsUrl('https://www.google.com/maps/place/fixture'),'https://www.google.com/maps/place/fixture');
 for(const url of ['javascript:alert(1)','http://maps.app.goo.gl/fixture','https://www.google.com.evil.test/maps','https://www.google.com/search','https://user@maps.app.goo.gl/fixture','https://maps.app.goo.gl:444/fixture']){
  assert.equal(template.mapsUrl(url),'',url);
 }
});

test('renders patient text and placeholders without evaluating input recursively',()=>{
 const render=template.render(
  'Hola {paciente} {sin_marcador} {fecha} {hora}\n{profesional}\n{direccion}\n{ubicacion}\n{consultorio}',
  {nombre_consultorio:'Consultorio ficticio',direccion_consultorio:'Calle de prueba #1',whatsapp_contacto:'3312345678'},
  {patient:'<img> {consultorio}',date:'18/12/2026',hour:'10:00',professional:'Prueba'}
 );
 assert.equal(render,'Hola <img> {consultorio} {sin_marcador} 18/12/2026 10:00\nProfesional: Prueba\nDirección: Calle de prueba #1\nhttps://www.google.com/maps/search/?api=1&query=Calle%20de%20prueba%20%231\nConsultorio ficticio\n\nWhatsApp del consultorio: https://wa.me/523312345678');
});

function mockRoutes(){
 const src=fs.readFileSync(require.resolve('../src/routes/recordatorios.routes'),'utf8');
 const calls=[],routes={},pool={query:async(...args)=>{calls.push(args);return [[]];}};
 const requireStub=name=>{
  if(name==='express')return {Router:()=>({get:(path,fn)=>routes['GET '+path]=fn,patch:(path,fn)=>routes['PATCH '+path]=fn})};
  if(name==='../config/database')return pool;
  if(name==='../services/reminder-email-template')return template;
  if(name==='../services/reminders')return {};
  throw Error('Unexpected dependency '+name);
 };
 new Function('require','module',src)(requireStub,{exports:{}});
 const res={code:200,status(n){this.code=n;return this;},json(body){this.body=body;return this;}};
 const required={nombreConsultorio:'Samantha',direccionConsultorio:'',horaEnvio:9,diasAntes:[1],horasAntes:[1],correoHabilitado:false,whatsappHabilitado:false};
 return {calls,res,patch:patch=>routes['PATCH /configuracion']({body:{...required,...patch}},res,assert.fail)};
}

test('legacy configuration requests preserve omitted personalization fields',async()=>{
 const {calls,patch,res}=mockRoutes();
 await patch({});
 assert.equal(res.code,200);
 assert.equal(calls.length,1);
 assert.doesNotMatch(calls[0][0],/plantilla_correo|url_ubicacion|whatsapp_contacto/);
 assert.equal(calls[0][1].length,7);
});

test('successful optional configuration stores normalized values or explicit null',async()=>{
 const {calls,patch,res}=mockRoutes();
 await patch({plantillaCorreo:' Hola {paciente} ',urlUbicacion:'https://maps.app.goo.gl/fixture',whatsappContacto:'+52 3312345678'});
 assert.equal(res.code,200);
 assert.deepEqual(calls[0][1].slice(7),['Hola {paciente}','523312345678','https://maps.app.goo.gl/fixture']);
 await patch({plantillaCorreo:'',urlUbicacion:'',whatsappContacto:''});
 assert.deepEqual(calls[1][1].slice(7),[null,null,null]);
});

test('invalid personalization is rejected before touching stored configuration',async()=>{
 const {calls,patch,res}=mockRoutes();
 for(const input of [{urlUbicacion:'javascript:alert(1)'},{plantillaCorreo:'breve'},{plantillaCorreo:'a'.repeat(2001)},{whatsappContacto:'1234'}]){
  await patch(input);
  assert.equal(res.code,400);
 }
 assert.equal(calls.length,0);
});
