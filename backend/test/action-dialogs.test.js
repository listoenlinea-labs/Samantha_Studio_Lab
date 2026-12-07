'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const source=read('docs/assets/js/samantha-action-dialogs.js');
function fixture(){
 const els={},listeners={},timers=[],doc={activeElement:null};
 function element(){
  const events={};const node={isConnected:true,disabled:false,open:false,hidden:false,dataset:{},value:'',textContent:'',
   addEventListener(k,f){events[k]=f;},setAttribute(){},querySelector(s){return els[s]??=element();},focus(){doc.activeElement=node;},showModal(){node.open=true;},close(){node.open=false;node.fire('close');},
   fire(k,e={preventDefault(){},stopImmediatePropagation(){}}){events[k]?.(e);}};
  return node;
 }
 const opener=doc.activeElement=element();doc.body={append(){}};doc.createElement=element;
 const window={addEventListener(k,f){listeners[k]=f;}};
 vm.runInNewContext(source,{window,document:doc,setTimeout:f=>timers.push(f)});
 return {api:window.SSLDialogs,els,listeners,timers,doc,opener};
}
const opts={title:'¿Eliminar archivo?',description:'<img src=x>',action:'Eliminar archivo',kind:'danger'};
test('aceptar, cancelar, Escape, X y navegación; ningún competidor autoriza otra acción',async()=>{
 const {api,els,doc,opener,listeners}=fixture();
 let p=api.ask(opts);assert.equal(els['#ssl-action-description'].textContent,'<img src=x>');assert.equal(doc.activeElement,els['.ssl-action-cancel']);assert.equal(await api.ask(opts),false);
 els['.ssl-action-cancel'].fire('click');assert.equal(await p,false);assert.equal(doc.activeElement,opener);
 p=api.ask(opts);els['.ssl-action-form'].fire('submit');assert.equal(await p,true);
 p=api.ask(opts);els['.ssl-action-x'].fire('click');assert.equal(await p,false);
 p=api.ask(opts);listeners.keydown({key:'Escape',preventDefault(){},stopImmediatePropagation(){}});assert.equal(await p,false);
 p=api.ask(opts);listeners.pagehide();assert.equal(await p,false);assert.equal(await api.ask(opts),false);listeners.pageshow();
 p=api.ask(opts);els['.ssl-action-form'].fire('submit');assert.equal(await p,true);
});
test('motivo obligatorio de anulación: texto vacío no confirma y cancelar no escribe',async()=>{
 const {api,els,doc}=fixture();const input=()=>els['.ssl-action-field textarea'];
 let p=api.input({title:'¿Anular movimiento?',required:true,label:'Motivo de anulación'});
 input().value='  ';els['.ssl-action-form'].fire('submit');assert.equal(api.isOpen(),true);assert.equal(doc.activeElement,input());
 input().value='Registro duplicado';els['.ssl-action-form'].fire('submit');assert.equal(await p,'Registro duplicado');
 p=api.input({title:'Motivo',initial:'Original'});assert.equal(input().value,'Original');els['.ssl-action-x'].fire('click');assert.equal(await p,null);
});
test('avisos simultáneos esperan a la confirmación y se muestran en orden',async()=>{
 const {api,els,timers}=fixture();const p=api.ask(opts),a=api.notice({title:'Primer aviso'}),b=api.notice({title:'Segundo aviso'});
 assert.equal(els['#ssl-action-title'].textContent,opts.title);
 els['.ssl-action-cancel'].fire('click');assert.equal(await p,false);
 timers.shift()();assert.equal(els['#ssl-action-title'].textContent,'Primer aviso');
 els['.ssl-action-form'].fire('submit');assert.equal(await a,true);
 timers.shift()();assert.equal(els['#ssl-action-title'].textContent,'Segundo aviso');
 els['.ssl-action-form'].fire('submit');assert.equal(await b,true);assert.equal(api.isOpen(),false);
});
test('finalizar odontograma no envía PATCH si cambia la versión mientras se confirma',async()=>{
 const history=read('docs/assets/js/patient-history.js'),start=history.indexOf('  async function finalizeOdontogram()'),end=history.indexOf('  async function removeFinding(',start);
 const make=mutate=>{
  const original={idOdontograma:15,estado:'BORRADOR'},state={odontogram:original},button={isConnected:true,disabled:false},sent=[];
  const window={SSLDialogs:{ask:async()=>mutate(state,button)}},doc={getElementById:()=>button};
  const finalize=new Function('state','window','document','api','notify','loadOdontograms',history.slice(start,end)+';return finalizeOdontogram;')(state,window,doc,async(url,options)=>sent.push({url,options}),()=>{},async()=>{});
  return {finalize,sent};
 };
 const changed=make(s=>{s.odontogram={idOdontograma:16,estado:'BORRADOR'};return true;});await changed.finalize();assert.equal(changed.sent.length,0);
 const canceled=make(()=>false);await canceled.finalize();assert.equal(canceled.sent.length,0);
 const stable=make(()=>true);await stable.finalize();assert.equal(stable.sent.length,1);assert.equal(stable.sent[0].url,'/odontogramas/15/finalizar');
});
test('STL: no se guarda otro archivo o expediente si cambia durante la confirmación',async()=>{
 const media=read('docs/assets/js/patient-media.js'),start=media.indexOf(' async function persistSeries()'),end=media.indexOf(' function bindEvents()',start);
 const make=mode=>{
  const sent=[],file={name:'original.stl',size:400};
  const build=new Function('file','mode','sent','window','stlFromSelection','uploadFile','finishProgress','message','refresh',
   'let modeToken=1,selection=[file];'+media.slice(start,end)+';return {persistSeries,change:()=>{if(mode==="file")selection=[{name:"otro.stl",size:400}];if(mode==="patient")modeToken++;}};');
  let fn;const window={SSLDialogs:{ask:async()=>{fn.change();return mode!=='cancel';}}};
  fn=build(file,mode,sent,window,async()=>true,async(f)=>sent.push(f.name),()=>{},()=>{},async()=>{});return {fn,sent};
 };
 for(const mode of ['file','patient','cancel']){const {fn,sent}=make(mode);await fn.persistSeries();assert.deepEqual(sent,[]);}
 const {fn,sent}=make('ok');await fn.persistSeries();assert.deepEqual(sent,['original.stl']);
});
test('no quedan alertas, confirmaciones o capturas nativas en código propio y todas las páginas consumidoras cargan el componente primero',()=>{
 const native=/(?:^|[^\w$.])(?:window\s*\.\s*)?(?:alert|confirm|prompt)\s*\(/m;
 const consumer=/(?:clinic-app|patient-history|patient-media|samantha-finanzas|samantha-session)\.js(?:\?[^"']*)?["']/;
 function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){if(e.name==='vendor')continue;const file=path.join(dir,e.name);if(e.isDirectory())walk(file);else if(/\.(js|html)$/.test(e.name)&&!e.name.endsWith('.min.js')){const s=fs.readFileSync(file,'utf8');assert.doesNotMatch(s,native,file);if(e.name.endsWith('.html')&&consumer.test(s)){assert.match(s,/samantha-action-dialogs\.css\?v=/,file);assert.ok(s.indexOf('samantha-action-dialogs.js')>=0&&s.indexOf('samantha-action-dialogs.js')<s.search(consumer),file);}}}}
 walk(path.join(root,'docs'));
});
test('se conservan las rutas clínicas, guardas de contexto y confirmaciones de recetas',()=>{
 const clinic=read('docs/assets/js/clinic-app.js'),history=read('docs/assets/js/patient-history.js'),media=read('docs/assets/js/patient-media.js'),finance=read('docs/assets/js/samantha-finanzas.js'),session=read('docs/assets/js/samantha-session.js');
 assert.match(clinic,/Number\(button.dataset.appointmentDelete\)!==id/);
 assert.match(history,/state\.periodontogram!==target/);assert.match(history,/JSON\.stringify\(payload\)!==JSON\.stringify\(readPayload\(\)\)/);
 assert.match(media,/token!==modeToken\|\|!del\.isConnected/);
 assert.match(finance,/state\.seq!==seq\|\|!state\.rows\.includes\(row\)/);assert.match(finance,/JSON\.stringify\(\{motivo:reason\}\)/);
 assert.match(session,/SSLDialogs\.notice/);
 assert.match(read('docs/assets/js/patient-prescriptions.js'),/¿Salir sin guardar\?/);
});
