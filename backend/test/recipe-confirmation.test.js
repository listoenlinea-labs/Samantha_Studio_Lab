const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {BODY_GAP_PT}=require('../src/services/recipe-document');
const read=p=>fs.readFileSync(path.resolve(__dirname,'../..',p),'utf8');
const source=read('docs/assets/js/patient-prescriptions.js');
test('recetas y expediente comparten confirmación accesible sin confirmaciones nativas',()=>{
 assert.doesNotMatch(source,/\bconfirm\s*\(/);
 assert.match(source,/data-rx-confirm aria-labelledby="ssl-rx-confirm-title" aria-describedby="ssl-rx-confirm-description"/);
 assert.match(source,/data-rx-confirm-cancel autofocus/);
 for(const title of ['¿Salir sin guardar?','¿Eliminar receta?','¿Limpiar receta?'])assert.ok(source.includes(title));
 assert.match(read('docs/recetas.html'),/patient-prescriptions\.js\?v=20261206-confirm-spacing/);
 assert.match(read('docs/historial-paciente.html'),/patient-prescriptions\.js\?v=20261206-confirm-spacing/);
});
test('confirmación: aceptar, cancelar, Escape, X, foco y desmontaje',async()=>{
 const doc={activeElement:null},els={};
 function el(){return {isConnected:true,open:false,returnValue:'',dataset:{},listeners:{},addEventListener(n,f){this.listeners[n]=f;},focus(){doc.activeElement=this;},showModal(){this.open=true;},close(v){this.open=false;this.returnValue=v;this.listeners.close?.();},click(){this.listeners.click?.();},querySelector(s){return els[s]??=el();}};}
 const root=el(),opener=doc.activeElement=el();
 const start=source.indexOf('function mountConfirmation(root)'),end=source.indexOf('async function show(context)',start);
 const mount=new Function('document',source.slice(start,end)+';return mountConfirmation;')(doc);
 const modal=mount(root),opts={title:'¿Salir sin guardar?',description:'Prueba',action:'Salir',cancelLabel:'Seguir editando',kind:'warning'};
 let result=modal.ask(opts);
 assert.equal(doc.activeElement,els['[data-rx-confirm-cancel]']);
 assert.equal(await modal.ask(opts),false);
 els['[data-rx-confirm-cancel]'].click();assert.equal(await result,false);assert.equal(doc.activeElement,opener);
 result=modal.ask(opts);els['[data-rx-confirm-accept]'].click();assert.equal(await result,true);
 result=modal.ask(opts);els['[data-rx-confirm]'].listeners.cancel({preventDefault(){}});assert.equal(await result,false);
 result=modal.ask(opts);els['[data-rx-confirm-close]'].click();assert.equal(await result,false);
 result=modal.ask(opts);modal.dispose();assert.equal(await result,false);
});
test('margen extra de 5 mm en PDF y proporcional en vista HTML',()=>{
 assert.ok(Math.abs(BODY_GAP_PT-14.173228346456694)<1e-10);
 const service=read('backend/src/services/recipe-document.js'),css=read('docs/assets/css/samantha-recipes.css');
 assert.match(service,/if\(diagnostico\)field\('Diagnóstico',diagnostico\);[\s\S]*?doc\.y\+=BODY_GAP_PT;[\s\S]*?text\('Medicamentos e indicaciones'\)/);
 assert.match(service,/if\(doc\.y\+BODY_GAP_PT\+42>doc\.page\.height-doc\.page\.margins\.bottom\)doc\.addPage\(\)/);
 assert.match(css,/\.ssl-rx-paper hr\{margin-top:calc\(12px \+ 2\.381cqw\)/);
});
