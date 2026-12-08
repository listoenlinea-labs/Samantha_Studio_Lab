function engine(){
 const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const rules=[
 ['facturacion','view','Facturación',/\b(facturas?|facturacion|facturar|cfdi|timbrar|rfc|xml)\b/],
 ['recordatorios','view','Recordatorios',/\b(recordatorios?|notificaciones?|whatsapp|avisar)\b/],
 ['agenda','new-appointment','Agendar cita',/\b(agendar|programar|reservar|nueva cita|crear cita|dar cita|registrar cita)\b/],
 ['agenda','view','Consultar agenda',/\b(agenda|citas?|horarios?|reagendar|cancelar cita|mover cita|sillas?)\b/],
 ['pacientes','new-patient','Registrar paciente',/\b(nuevo paciente|nueva paciente|registrar (?:un )?paciente|alta de paciente|agregar (?:un )?paciente)\b/],
 ['pacientes','patient','Abrir odontograma',/\b(odontogramas?|dientes|piezas dentales)\b/,'odontogram',true],
 ['pacientes','patient','Abrir periodontograma',/\b(periodontogramas?|sondaje|periodoncia)\b/,'perio',true],
 ['pacientes','patient','Abrir multimedia clínica',/\b(stl|modelos? 3d|escaneos?|cbct|dicom|tomografias?|multimedia)\b/,'media',true],
 ['pacientes','patient','Abrir radiografías del paciente',/\b(radiografias?|rayos x)\b.*\b(de|paciente)\b/,'radiographs',true],
 ['radiografias','view','Rayos X',/\b(radiografias?|rayos x)\b/],
 ['pacientes','patient','Abrir archivos del paciente',/\b(archivos?|documentos?)\b.*\b(paciente|expediente|de)\b/,'files',true],
 ['pacientes','patient','Abrir prescripciones del paciente',/\b(recetas?|prescripciones?)\b.*\b(de|para|paciente)\b/,'prescriptions'],
 ['recetas','view','Recetas PDF',/\b(recetas?|prescripciones?|recetar|firma|firmar)\b/],
 ['finanzas','view','Finanzas y cuentas por cobrar',/\b(pagos?|cobros?|abonos?|adeudos?|debe|saldo|cuentas por cobrar|ingresos?|egresos?|gastos?|ganancias?|finanzas|caja|cuanto (?:cobre|gane|gaste))\b/],
 ['tratamientos','view','Tratamientos',/\b(tratamientos?|presupuestos?|sesiones?)\b/],
 ['seguimientos','view','Seguimientos',/\b(seguimientos?|tareas?)\b/],
 ['operacion','view','Jornada clínica',/\b(jornada|atender|operacion clinica|asistencias?|check in|por atender)\b/],
 ['inventario','view','Inventario',/\b(inventario|insumos?|stock|existencias?|materiales?|productos?|caducidad)\b/],
 ['reportes','view','Reportes',/\b(reportes?|informes?|estadisticas?|indicadores?)\b/],
 ['configuracion','view','Configuración',/\b(configuracion|ajustes|contrasena|usuarios?|permisos?|roles?)\b/],
 ['pacientes','patient','Abrir ficha del paciente',/\b(pacientes?|expedientes?|historia clinica|historial clinico|filiacion|tutores?|familia|hermanos?|cambiar telefono|editar datos|buscar nombre)\b/],
 ['dashboard','view','Inicio',/\b(inicio|resumen|tablero|dashboard)\b/]];
 function dateFor(raw,today){const q=norm(raw),m=String(raw).match(/\b(\d{4}-\d{2}-\d{2})\b/);if(m){const d=new Date(m[1]+'T12:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===m[1]?m[1]:null;}if(/\b(pasado manana|manana|hoy|ayer)\b/.test(q)){const d=new Date(today+'T12:00:00Z');if(!Number.isFinite(d.getTime()))return null;d.setUTCDate(d.getUTCDate()+(/\bpasado manana\b/.test(q)?2:/\bmanana\b/.test(q)?1:/\bayer\b/.test(q)?-1:0));return d.toISOString().slice(0,10);}return null;}
 function respond(raw,state={},ctx){
  const q=norm(String(raw).slice(0,500)),reply=(message,actions=[],next={},lookup=null)=>({message,actions,state:next,lookup});
  if(!q)return reply('Escribe qué necesitas hacer.',[],state);
  if(/^(cancelar|reiniciar|otra cosa|empezar de nuevo)$/.test(q))return reply('De acuerdo. ¿En qué te ayudo?');
  const date=dateFor(raw,ctx.today);if(/\b\d{4}-\d{2}-\d{2}\b/.test(String(raw))&&!date)return reply('Esa fecha no es válida.',[],state);
  const pick=rules.find(r=>r[3].test(q)),r=pick||state.pending;
  const act=(r,extra={})=>({view:r[0],kind:r[1],label:r[2],...(r[4]?{tab:r[4]}:{}),...extra});
  if(!r){return reply('No identifiqué la solicitud. Prueba con «agendar cita», «buscar paciente» o «hacer receta».');}
  if(!ctx.allowed(r[0])||r[5]&&ctx.role==='Recepcionista'||r[1]==='new-appointment'&&ctx.role==='Asistente')return reply('Esta acción no está disponible en tu vista.');
  if(r[1]==='patient'){
   let candidate=pick?q.replace(/^.*?\b(?:paciente|de|para|a)\s+/,'').trim():String(raw).trim();
   if(pick&&candidate===q)candidate='';
   candidate=candidate.replace(/^(?:un|una|el|la|del|de|paciente)\s+/i,'').trim();
   if(!candidate||/^(pacientes?|nombre|folio|expediente)$/.test(norm(candidate)))return reply('¿De qué paciente? Escribe su nombre o apellidos.',[{view:'pacientes',kind:'view',label:'Abrir directorio'}],{pending:r});
   return reply('Buscaré coincidencias en el directorio.',[],{pending:r},{query:candidate.slice(0,80),action:act(r)});
  }
  if(r[1]==='new-appointment')return reply('Abre el formulario de cita y selecciona al paciente, la silla y el horario. No se guardará nada automáticamente.',[act(r,date?{date}:{})]);
  if(r[0]==='agenda')return reply('Te llevo a la agenda'+(date?' del '+date:'')+'.',[act(r,date?{date}:{})]);
  if(r[0]==='recetas')return reply('Abre Recetas PDF. Tú seleccionas al paciente y redactas las indicaciones.',[act(r)]);
  return reply('Puedes continuar en '+r[2]+'. No guardaré cambios por ti.',[act(r)]);
 }
 return {norm,dateFor,respond};
}
const engineApi=engine();
export const respond=engineApi.respond;
export const dateFor=engineApi.dateFor;
export function mount({launch,role,allowed,today,go,notify,lookup,modules}){
 const icons={spark:'<path d="m12 2 2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6z"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',people:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5"/>',doc:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/>',wallet:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18m-5 5h2"/>',heart:'<path d="M20 8c0 5-8 11-8 11S4 13 4 8a4 4 0 0 1 8-2 4 4 0 0 1 8 2Z"/>',bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4M5 5l3 3m8 8 3 3M19 5l-3 3M8 16l-3 3"/>'};
 const style=document.createElement('style');style.textContent=`
 #sslAssistant[hidden],#sslAssistant [hidden]{display:none!important}
 #sslAssistant{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:20px;background:#4a355d66;overscroll-behavior:contain;font:14px/1.5 system-ui,sans-serif;color:#4f405e}
 #sslAssistant *{box-sizing:border-box}#sslAssistant .ssl-as-mark svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
 #sslAssistant .ssl-as-panel{width:min(690px,100%);height:min(700px,100%);min-height:0;max-height:100%;display:flex;flex-direction:column;overflow:hidden;background:#fffafd;border:1px solid #e8dfef;border-radius:25px;box-shadow:0 25px 80px #58426e3b}
 #sslAssistant .ssl-as-head{flex:none;display:flex;align-items:center;gap:12px;padding:19px 20px 13px}
 #sslAssistant .ssl-as-brand,#sslAssistant .ssl-as-mark{display:grid;place-items:center;flex:none;background:#eee4f6;color:#74538e;border-radius:13px;width:43px;height:43px;font-size:24px}
 #sslAssistant .ssl-as-title{flex:1;min-width:0}#sslAssistant .ssl-as-title strong{display:block;font-size:20px;letter-spacing:-.03em}#sslAssistant .ssl-as-title small{display:block;color:#81718d;font-size:12px}
 #sslAssistant .ssl-as-close{display:grid;place-items:center;flex:none;width:38px;height:38px;border:1px solid #e8dfef;border-radius:12px;background:#f8f3fb;color:#766184;font-size:24px}
 #sslAssistant .ssl-as-tabs{flex:none;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;padding:4px;margin:0 20px 9px;background:#f1eaf6;border-radius:13px}
 #sslAssistant .ssl-as-tabs button{min-width:0;min-height:38px;border:0;border-radius:10px;background:transparent;color:#766184;font:650 12px system-ui,sans-serif;white-space:nowrap}
 #sslAssistant .ssl-as-tabs button[aria-pressed=true]{background:#fff;color:#74538e;box-shadow:0 2px 7px #58426e15}
 #sslAssistant .ssl-as-scroll{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:12px 20px 18px}
 #sslAssistant .ssl-as-welcome{padding:18px;background:linear-gradient(120deg,#f0e5f8,#fff1f6);border:1px solid #e8dfef;border-radius:19px;margin-bottom:16px}
 #sslAssistant .ssl-as-welcome small{font-size:11px;color:#806294;letter-spacing:.06em;font-weight:750;text-transform:uppercase}
 #sslAssistant .ssl-as-welcome h2{margin:5px 0;font-size:22px;line-height:1.25;letter-spacing:-.035em}#sslAssistant .ssl-as-welcome p{margin:5px 0 0;color:#81718d;font-size:13px}
 #sslAssistant .ssl-as-label{margin:0 0 9px;font-size:12px;color:#81718d;font-weight:700}
 #sslAssistant .ssl-as-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
 #sslAssistant .ssl-as-item{display:flex;align-items:center;gap:9px;min-width:0;min-height:58px;padding:9px;border:1px solid #e8dfef;background:white;border-radius:13px;color:#4f405e;text-align:left;font:650 12px/1.35 system-ui,sans-serif}
 #sslAssistant .ssl-as-item:hover{background:#faf5fe;border-color:#d7c3e9}
 #sslAssistant .ssl-as-mark{width:34px;height:34px;border-radius:10px;font-size:19px}
 #sslAssistant .ssl-as-copy{flex:1;min-width:0;overflow-wrap:anywhere}#sslAssistant .ssl-as-copy small{display:block;font-size:11px;font-weight:400;color:#81718d;margin-top:3px}
 #sslAssistant .ssl-as-log{display:flex;flex-direction:column;gap:12px}#sslAssistant .ssl-as-bubble{align-self:flex-start;max-width:94%;padding:12px 14px;border-radius:5px 17px 17px 17px;background:#f4f0f8;white-space:pre-wrap;overflow-wrap:anywhere}#sslAssistant .ssl-as-bubble.user{align-self:flex-end;background:#eee3f7;border-radius:17px 5px 17px 17px}
 #sslAssistant .ssl-as-answer{display:flex;width:100%;align-items:center;justify-content:space-between;gap:8px;margin-top:9px;border:1px solid #dccbe9;border-radius:12px;background:#fff;color:#74538e;padding:11px;font-weight:700;text-align:left}
 #sslAssistant .ssl-as-composer{flex:none;padding:11px 20px 13px;border-top:1px solid #e8dfef;background:#fffafd}
 #sslAssistant .ssl-as-form,#sslAssistant .ssl-as-search-wrap{display:flex;align-items:center;gap:8px;border:1px solid #e8dfef;border-radius:15px;background:#fff;padding:6px}
 #sslAssistant .ssl-as-form:focus-within,#sslAssistant .ssl-as-search-wrap:focus-within{border-color:#b99ad1;box-shadow:0 0 0 3px #eadcf4}
 #sslAssistant textarea,#sslAssistant input{flex:1;min-width:0;width:100%;border:0!important;outline:0!important;box-shadow:none!important;background:transparent;font:16px/1.4 system-ui,sans-serif;color:#4f405e;padding:10px 7px}
 #sslAssistant textarea{height:44px;min-height:44px;max-height:84px;resize:none;overflow:auto}
 #sslAssistant .ssl-as-send{display:grid;place-items:center;flex:none;width:44px;height:44px;border:0;border-radius:12px;background:#765391;color:white;font-size:23px}#sslAssistant .ssl-as-send:disabled{opacity:.45}
 #sslAssistant .ssl-as-hint{text-align:center;font-size:10px;color:#81718d;margin:7px 0 0}
 #sslAssistant .ssl-as-search-wrap{flex:none;margin:4px 20px 8px;padding:1px 10px;color:#766184}#sslAssistant .ssl-as-search-results{display:grid;gap:7px}#sslAssistant .ssl-as-quick .ssl-as-grid{grid-template-columns:1fr}
 #sslAssistant button:focus-visible{outline:2px solid #9874b4;outline-offset:2px}
 @media(max-width:820px){#sslAssistant{align-items:flex-end;padding:10px max(10px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left))}#sslAssistant .ssl-as-panel{height:min(740px,100%);border-radius:22px}#sslAssistant .ssl-as-head{padding:13px 12px 10px}#sslAssistant .ssl-as-tabs{margin:0 12px 6px}#sslAssistant .ssl-as-scroll{padding:9px 12px 12px}#sslAssistant .ssl-as-composer{padding:9px 12px}#sslAssistant .ssl-as-search-wrap{margin:4px 12px 8px}#sslAssistant .ssl-as-welcome{padding:14px}#sslAssistant .ssl-as-welcome h2{font-size:19px}}
 #sslAssistant.ssl-as-compact .ssl-as-head{padding:6px 10px}#sslAssistant.ssl-as-compact .ssl-as-brand{width:30px;height:30px}#sslAssistant.ssl-as-compact .ssl-as-title strong{font-size:15px}#sslAssistant.ssl-as-compact .ssl-as-title small,#sslAssistant.ssl-as-compact .ssl-as-hint{display:none}#sslAssistant.ssl-as-compact .ssl-as-tabs{margin-bottom:3px}#sslAssistant.ssl-as-compact .ssl-as-tabs button{min-height:30px}#sslAssistant.ssl-as-compact .ssl-as-composer{padding:6px 10px}
 @media(max-width:350px){#sslAssistant .ssl-as-grid{grid-template-columns:1fr}#sslAssistant .ssl-as-tabs button{font-size:11px}}
 `;document.head.append(style);
 const overlay=document.createElement('div');overlay.id='sslAssistant';overlay.hidden=true;overlay.innerHTML='<section class="ssl-as-panel" id="globalSearchPanel" role="dialog" aria-modal="true" aria-labelledby="ssl-as-assistant-title" tabindex="-1"><header class="ssl-as-head"><span class="ssl-as-brand" aria-hidden="true">✦</span><div class="ssl-as-title"><strong id="ssl-as-assistant-title">Asistente Listo</strong><small>Tu guía en Samantha’s Studio Lab</small></div><button type="button" class="ssl-as-close" aria-label="Cerrar">×</button></header><div class="ssl-as-tabs" role="group" aria-label="Modo de búsqueda"><button type="button" aria-pressed="true">Asistente</button><button type="button" aria-pressed="false">Buscar</button><button type="button" aria-pressed="false">Acciones rápidas</button></div><div class="ssl-as-search-wrap" hidden><span aria-hidden="true">⌕</span><input type="search" placeholder="Paciente o sección…" aria-label="Buscar paciente o sección" autocomplete="off"></div><div class="ssl-as-scroll"><div class="ssl-as-start"><div class="ssl-as-welcome"><small>TU ESPACIO, TU CONSULTORIO</small><h2>¿Qué necesitas hacer hoy?</h2><p>Encuentra tus pacientes, citas y herramientas en segundos.</p></div><p class="ssl-as-label">Sugerencias para comenzar</p><div class="ssl-as-grid"></div></div><div class="ssl-as-log" role="log" aria-live="polite"></div><div class="ssl-as-search-results" hidden></div><div class="ssl-as-quick" hidden><p class="ssl-as-label">Elige una acción</p><div class="ssl-as-grid"></div></div></div><div class="ssl-as-composer"><form class="ssl-as-form"><textarea rows="1" maxlength="500" placeholder="¿Qué necesitas hacer?" aria-label="Escribe tu consulta" autocomplete="off" enterkeyhint="send"></textarea><button class="ssl-as-send" type="submit" aria-label="Enviar" disabled>→</button></form><p class="ssl-as-hint">Navegación guiada · No guarda cambios ni genera indicaciones médicas.</p></div></section>';document.body.append(overlay);
 const $=s=>overlay.querySelector(s),panel=$('.ssl-as-panel'),scroll=$('.ssl-as-scroll'),start=$('.ssl-as-start'),log=$('.ssl-as-log'),quick=$('.ssl-as-quick'),results=$('.ssl-as-search-results'),search=$('input'),searchWrap=$('.ssl-as-search-wrap'),composer=$('.ssl-as-composer'),field=$('textarea'),sendBtn=$('.ssl-as-send'),tabs=[...overlay.querySelectorAll('.ssl-as-tabs button')];
 let state={},frame=0,overflow='',priorFocus=null,priorInert=false;
 const shell=document.getElementById('app')||document.getElementById('patientHistoryApp'),mobile=()=>matchMedia('(max-width:820px), (pointer:coarse)').matches;
 const suggestions=[['facturacion','Emitir factura','CFDI y comprobantes','doc'],['agenda','Agendar cita','Selecciona paciente y horario','calendar'],['agenda','¿Qué citas tengo mañana?','Consulta tu agenda','calendar'],['pacientes','Registrar paciente','Crear ficha de paciente','people'],['pacientes','Abrir odontograma','Buscar expediente','heart'],['pacientes','Ver periodontograma','Buscar expediente','heart'],['recetas','Hacer receta','Editor y PDF','doc'],['tratamientos','Ver tratamientos','Catálogo y costos','heart'],['seguimientos','Ver seguimientos','Tareas y avisos','bell'],['inventario','Ver inventario','Insumos del consultorio','doc'],['finanzas','Registrar pago','Finanzas y caja','wallet'],['reportes','Ver reportes','Indicadores','doc'],['recordatorios','Ver recordatorios','Correo y WhatsApp','bell']];
 const can=view=>allowed(view);
 const nav=()=>modules().map(m=>[m.view,m.label,'Abrir sección',({agenda:'calendar',pacientes:'people',recetas:'doc',finanzas:'wallet',recordatorios:'bell',configuracion:'gear'})[m.view]||'doc']);
 let request=0,controller=null,timer=0,mode='assistant';
 function cancel(){request++;clearTimeout(timer);controller?.abort();controller=null;}
 function card(name,detail,symbol,fn){const b=document.createElement('button');b.type='button';b.className='ssl-as-item';const mark=document.createElement('span');mark.className='ssl-as-mark';mark.setAttribute('aria-hidden','true');mark.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+(icons[symbol]||icons.doc)+'</svg>';const text=document.createElement('span');text.className='ssl-as-copy';text.textContent=name;const small=document.createElement('small');small.textContent=detail;text.append(small);b.append(mark,text);b.onclick=fn;return b;}
 function execute(action){close(false);Promise.resolve(go(action)).catch(()=>notify('No se pudo abrir la sección.'));}
 function bubble(message,user=false,actions=[]){const d=document.createElement('div');d.className='ssl-as-bubble'+(user?' user':'');d.textContent=message;for(const action of actions){const b=document.createElement('button');b.type='button';b.className='ssl-as-answer';b.textContent=action.label+' →';b.onclick=()=>execute(action);d.append(b);}log.append(d);while(log.children.length>30)log.firstElementChild.remove();scroll.scrollTop=scroll.scrollHeight;}
 function sync(){sendBtn.disabled=!field.value.trim();field.style.height='44px';field.style.height=Math.min(84,Math.max(44,field.scrollHeight))+'px';}
 async function send(value){const text=String(value).trim().slice(0,500);if(!text)return;cancel();setMode('assistant',false);start.hidden=true;field.value='';sync();bubble(text,true);const r=engineApi.respond(text,state,{role:role(),allowed:can,today:today()});state=r.state;
 if(!r.lookup){bubble(r.message,false,r.actions);}
 else{
  const serial=++request;controller=new AbortController();const pending=document.createElement('p');pending.className='ssl-as-label';pending.textContent='Buscando coincidencias…';log.append(pending);scroll.scrollTop=scroll.scrollHeight;
  try{const data=await lookup(r.lookup.query,controller.signal);if(serial!==request||overlay.hidden||mode!=='assistant')return;const hits=(data.pacientes||[]).filter(p=>Number.isSafeInteger(Number(p.idPaciente))&&Number(p.idPaciente)>0);bubble(hits.length?'Selecciona el expediente correcto.':'No encontré coincidencias. Escribe otro nombre o abre Pacientes.',false,hits.length?hits.map(p=>({...r.lookup.action,label:p.nombre+' · Exp. '+p.idPaciente,patientId:Number(p.idPaciente)})):[{kind:'view',view:'pacientes',label:'Abrir directorio'}]);}catch(err){if(serial===request&&err.name!=='AbortError')bubble('No se pudo consultar el directorio. Intenta nuevamente.');}finally{pending.remove();}
 }
 if(mobile())field.blur();else if(!overlay.hidden&&mode==='assistant')field.focus({preventScroll:true});}
 function fill(target){target.replaceChildren();for(const [view,name,detail,symbol] of suggestions){if(can(view)&&!(role()==='Recepcionista'&&/odontograma|periodontograma/.test(name))&&!(role()==='Asistente'&&name==='Agendar cita'))target.append(card(name,detail,symbol,()=>{state={};send(name);}));}}
 function searchNow(){cancel();results.replaceChildren();const q=engineApi.norm(search.value),raw=search.value.trim().slice(0,80);
 for(const [view,name,detail,symbol] of nav().filter(n=>can(n[0])&&(!q||engineApi.norm(n[1]+' '+n[2]).includes(q))).slice(0,q?10:6))results.append(card(name,detail,symbol,()=>execute({kind:'view',view})));
 if(raw.length<2)return;const serial=++request;timer=setTimeout(async()=>{controller=new AbortController();try{const data=await lookup(raw,controller.signal);if(serial!==request||overlay.hidden||mode!=='search')return;
 if(can('pacientes'))for(const p of data.pacientes||[])results.append(card(p.nombre,'Paciente · '+p.idPaciente,'people',()=>execute({kind:'patient',view:'pacientes',patientId:Number(p.idPaciente)})));
 if(can('agenda'))for(const c of data.citas||[])results.append(card(c.paciente,c.fecha+' · '+c.hora,'calendar',()=>execute({kind:'appointment',view:'agenda',date:c.fecha,id:Number(c.idCita)})));
 if(can('tratamientos'))for(const t of data.tratamientos||[])results.append(card(t.nombre,t.categoria||'Tratamiento','heart',()=>execute({kind:'treatment',view:'tratamientos',name:t.nombre})));
 if(!results.children.length){const p=document.createElement('p');p.className='ssl-as-label';p.textContent='No encontramos coincidencias.';results.append(p);}
 }catch(err){if(serial===request&&err.name!=='AbortError'){const p=document.createElement('p');p.textContent='No se pudieron consultar los registros. Intenta de nuevo.';results.append(p);}}},250);}
 function setMode(next,focus=true){if(mode!==next)cancel();mode=next;tabs.forEach((b,i)=>b.setAttribute('aria-pressed',String(['assistant','search','quick'][i]===next)));start.hidden=next!=='assistant'||!!log.children.length;log.hidden=next!=='assistant';composer.hidden=next!=='assistant';searchWrap.hidden=results.hidden=next!=='search';quick.hidden=next!=='quick';if(next==='search')searchNow();if(focus&&!mobile()){if(next==='assistant')field.focus();if(next==='search')search.focus();}scroll.scrollTop=0;}
 tabs.forEach((b,i)=>b.onclick=()=>setMode(['assistant','search','quick'][i]));field.addEventListener('input',sync);$('.ssl-as-form').onsubmit=e=>{e.preventDefault();send(field.value);};field.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send(field.value);}};search.oninput=searchNow;
 function resize(){if(overlay.hidden)return;const v=window.visualViewport;if(v){overlay.style.inset='auto';overlay.style.top=v.offsetTop+'px';overlay.style.left=v.offsetLeft+'px';overlay.style.width=v.width+'px';overlay.style.height=v.height+'px';}overlay.classList.toggle('ssl-as-compact',(v?.height||innerHeight)<470);}
 function schedule(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;resize();});}
 function keys(e){if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close();return;}if(e.key!=='Tab')return;const nodes=[...panel.querySelectorAll('button:not(:disabled),input,textarea')].filter(n=>n.getClientRects().length);if(!nodes.length)return;const first=nodes[0],last=nodes[nodes.length-1];if(e.shiftKey&&(document.activeElement===first||document.activeElement===panel)){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}
 function open(){if(!overlay.hidden)return;state={};field.value=search.value='';log.replaceChildren();results.replaceChildren();fill(start.querySelector('.ssl-as-grid'));fill(quick.querySelector('.ssl-as-grid'));priorFocus=document.activeElement;overflow=document.body.style.overflow;priorInert=!!shell?.inert;if(shell)shell.inert=true;document.body.style.overflow='hidden';overlay.hidden=false;launch.setAttribute('aria-expanded','true');setMode('assistant',false);sync();panel.focus({preventScroll:true});window.visualViewport?.addEventListener('resize',schedule);window.visualViewport?.addEventListener('scroll',schedule);window.addEventListener('resize',schedule);document.addEventListener('keydown',keys,true);resize();}
 function close(restore=true){if(overlay.hidden)return;cancel();if(overlay.contains(document.activeElement))document.activeElement.blur();overlay.hidden=true;launch.setAttribute('aria-expanded','false');state={};field.value=search.value='';log.replaceChildren();results.replaceChildren();if(shell)shell.inert=priorInert;document.body.style.overflow=overflow;window.visualViewport?.removeEventListener('resize',schedule);window.visualViewport?.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);document.removeEventListener('keydown',keys,true);if(frame)cancelAnimationFrame(frame);frame=0;for(const key of ['inset','top','left','width','height'])overlay.style[key]='';if(restore)priorFocus?.focus({preventScroll:true});}
 $('.ssl-as-close').onclick=()=>close();overlay.onclick=e=>{if(e.target===overlay)close();};return {open,close,focus:()=>{if(mode==='search')search.focus({preventScroll:true});else if(mode==='assistant')field.focus({preventScroll:true});},isOpen:()=>!overlay.hidden};
}
