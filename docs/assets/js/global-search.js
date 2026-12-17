(function(){
'use strict';
const role=()=>{try{return localStorage.getItem('ssl-active-role')||'Administrador';}catch(_){return 'Administrador';}};
const entries=[['dashboard','Inicio','index.html'],['agenda','Agenda','agenda.html'],['pacientes','Pacientes','pacientes.html'],['recetas','Recetas PDF','recetas.html'],['recordatorios','Recordatorios','recordatorios.html'],['operacion','Jornada clínica','operacion.html'],['tratamientos','Tratamientos','tratamientos.html'],['seguimientos','Seguimientos','seguimientos.html'],['inventario','Inventario','inventario.html'],['radiografias','Rayos X','radiografias.html'],['finanzas','Finanzas y CxC','finanzas.html'],['reportes','Reportes','reportes.html'],['configuracion','Configuración','configuracion.html']];
const allowed=view=>entries.some(e=>e[0]===view)&&!(role()==='Recepcionista'&&['operacion','inventario','radiografias'].includes(view))&&!(role()!=='Administrador'&&['finanzas','reportes','configuracion'].includes(view));
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const validDate=s=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(s||''))return false;const d=new Date(s+'T12:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s;};
let modulePromise,panel,opening=false;
async function lookup(q,signal){const api=window.APP_CONFIG?.API_URL||location.origin+'/api';const response=await fetch(api+'/busqueda?q='+encodeURIComponent(String(q).slice(0,80)),{signal,credentials:'same-origin',cache:'no-store'});if(!response.ok)throw Error('Búsqueda no disponible');return response.json();}
function notify(message){const p=document.createElement('p');p.setAttribute('role','status');p.style.cssText='position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:9999;background:#fff;color:#65477d;border:1px solid #dac9e8;padding:14px;border-radius:12px;max-width:90vw;box-shadow:0 4px 20px #30223b25';p.textContent=message;document.body.append(p);setTimeout(()=>p.remove(),4000);}
async function go(a){
 if(!allowed(a.view))return notify('Esta sección no está disponible en tu vista.');
 const entry=entries.find(e=>e[0]===a.view),url=new URL(entry[2],location.href);
 if(a.kind==='patient'){
  if(a.view!=='pacientes'||!Number.isSafeInteger(a.patientId)||a.patientId<=0)return;
  const tabs=['odontogram','perio','media','radiographs','files','prescriptions'];
  if(role()==='Recepcionista'&&tabs.slice(0,5).includes(a.tab))return notify('Esta vista clínica no está disponible.');
  url.pathname=new URL('historial-paciente.html',location.href).pathname;url.searchParams.set('id',String(a.patientId));if(tabs.includes(a.tab))url.searchParams.set('view',a.tab);
 }else if(a.kind==='new-appointment'||a.kind==='appointment'||a.kind==='view'&&a.view==='agenda'){
  if(a.view!=='agenda')return;if(validDate(a.date))url.searchParams.set('fecha',a.date);
  if(a.kind==='appointment'&&Number.isSafeInteger(a.id)&&a.id>0)url.searchParams.set('cita',String(a.id));
  if(a.kind==='new-appointment'){if(role()==='Asistente')return notify('Esta vista no puede crear citas.');url.searchParams.set('asistente','nueva-cita');}
 }else if(a.kind==='new-patient'){if(a.view!=='pacientes')return;url.searchParams.set('asistente','nuevo-paciente');}
 else if(a.kind==='treatment'){if(a.view!=='tratamientos')return;url.searchParams.set('buscar',String(a.name).slice(0,120));}
 else if(a.kind!=='view')return;
 if (window.SSLNavigate && await window.SSLNavigate(url.href)) { panel?.close(false); return; }
 location.assign(url.href);
}
function init(){const launch=document.getElementById('globalSearchToggle');if(!launch||launch.dataset.assistantBound)return;launch.dataset.assistantBound='true';document.getElementById('globalSearchBackdrop')?.remove();
 async function open(){if(panel?.isOpen()){panel.close();return;}if(opening||document.querySelector('dialog[open],#modalBackdrop.open'))return;opening=true;launch.setAttribute('aria-busy','true');
 try{modulePromise ||= import('./assistant.js?v=20261208-fiscal-off');const mod=await modulePromise;if(!launch.isConnected||document.querySelector('dialog[open],#modalBackdrop.open'))return;panel ||= mod.mount({launch,role,allowed,today,lookup,go,notify,modules:()=>entries.filter(e=>allowed(e[0])).map(e=>({view:e[0],label:e[1]}))});panel.open();}catch(error){modulePromise=null;notify('No se pudo abrir el asistente. Intenta de nuevo.');}finally{opening=false;launch.removeAttribute('aria-busy');}}
 launch.addEventListener('click',open);document.addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'&&!document.querySelector('dialog[open],#modalBackdrop.open')){event.preventDefault();if(panel?.isOpen())panel.focus();else open();}});window.addEventListener('pagehide',()=>panel?.close(false));}
if(document.getElementById('globalSearchToggle'))init();else window.addEventListener('ssl:ready',init,{once:true});
})();
