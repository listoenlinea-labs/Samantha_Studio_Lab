(function(){
'use strict';
const mounted=new WeakMap();
const BASE=window.APP_CONFIG?.API_URL||location.origin+'/api';
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const localDate=value=>{const s=String(value||'');return s.replace(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2})$/,'$3/$2/$1 · $4')||'—';};
const fmt=new Intl.DateTimeFormat('es-MX',{timeZone:'America/Mexico_City',dateStyle:'short',timeStyle:'short'});
const attemptDate=value=>{const date=new Date(value||'');return Number.isNaN(date.valueOf())?'—':fmt.format(date);};
const stateLabel={ENVIADO:['Envío aceptado','ok'],FALLIDO:['Fallido','error'],ENVIANDO:['En proceso','pending']};
const DEFAULT='Hola {paciente},\n\nTe recordamos tu cita dental el {fecha} a las {hora}.\n{profesional}\n{direccion}\nSi necesitas cambiar tu cita, comunícate directamente con el consultorio.\n\n{consultorio}';
function mount(root){
 if(!root) return ()=>{};
 if(mounted.has(root))return mounted.get(root);
 const $=id=>root.querySelector('#'+id);
 const form=$('reminderConfigForm'),dialog=$('reminderHistoryDialog');
 if(!form||!dialog)return ()=>{};
 const controller=new AbortController(), {signal}=controller;
 const on=(node,event,fn)=>node.addEventListener(event,fn,{signal});
 let ready=false, customSupported=false, baseTemplate=DEFAULT, trigger=null,startOutside=false, busyLog=false;
 const name=key=>form.elements.namedItem(key);
 const list=key=>Array.from(form.querySelectorAll('[name="'+key+'"]:checked'),e=>Number(e.value));
 const save=form.querySelector('[type="submit"]');
 const logBody=$('reminderLogRows'), logStatus=$('sr-history-status'), refresh=$('refreshReminderLog');
 function notify(message,error=false){if(signal.aborted)return;const el=$('remindersNotice');el.hidden=false;el.textContent=message;el.classList.toggle('error',error);}
 async function api(path,options={}){
  const r=await fetch(BASE+path,{credentials:'same-origin',cache:'no-store',...options,signal,headers:options.body?{'Content-Type':'application/json'}:undefined});
  const data=await r.json().catch(()=>({}));
  if(!r.ok||data.ok!==true)throw Error(data.mensaje||'No se pudo conectar con recordatorios.');
  return data;
 }
 function setChecks(key,values){form.querySelectorAll('[name="'+key+'"]').forEach(element=>element.checked=values.includes(Number(element.value)));}
 function preview(){
  const clinic=name('nombreConsultorio').value.trim()||'Samantha Studio Lab';
  const address=name('direccionConsultorio').value.trim(), maps=name('urlUbicacion').value.trim();
  const digits=name('whatsappContacto').value.replace(/\D/g,'');
  const phone=digits.length===10?'52'+digits:/^52\d{10}$/.test(digits)?digits:'';
  const fields={paciente:'María Fernández',fecha:'18/12/2026',hora:'10:00',profesional:'Profesional: Equipo clínico',consultorio:clinic,direccion:address?'Dirección: '+address:'',ubicacion:maps||(address?'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(address):'')};
  $('sr-subject-clinic').textContent=clinic;
  $('sr-preview').textContent=(name('plantillaCorreo').value.trim()||baseTemplate).replace(/\{(paciente|fecha|hora|profesional|consultorio|direccion|ubicacion)\}/g,(_,k)=>fields[k]||'')+(phone?'\n\nWhatsApp del consultorio: https://wa.me/'+phone:'');
  const days=list('days'),hours=list('hours'),stamp=String(name('horaEnvio').value||9).padStart(2,'0')+':00';
  $('reminderScheduleSummary').textContent=days.length||hours.length?[
   days.length?days.join(', ')+' d. antes a las '+stamp:'',
   hours.length?hours.join(', ')+' h antes':'','Guadalajara'
  ].filter(Boolean).join(' · '):'Hora local de Guadalajara';
 }
 function providerState(providers){
  root.querySelectorAll('[data-provider]').forEach(element=>{
   const active=providers?.[element.dataset.provider]===true;
   element.dataset.ready=String(active);
   element.textContent=active?'Configurado':'Sin activar o configurar';
  });
 }
 function setCustom(enabled){
  customSupported=enabled;
  for(const field of ['plantillaCorreo','whatsappContacto','urlUbicacion'])name(field).disabled=!enabled;
  root.querySelectorAll('[data-reminder-marker],[data-reminder-action="reset"]').forEach(el=>el.disabled=!enabled);
 }
 async function config(){
  try{
   const {data}=await api('/recordatorios/configuracion');
   if(signal.aborted)return;
   for(const key of ['nombreConsultorio','direccionConsultorio','whatsappContacto','urlUbicacion'])name(key).value=data[key]??'';
   name('horaEnvio').value=data.horaEnvio??9;
   baseTemplate=data.plantillaPredeterminada||DEFAULT;
   name('plantillaCorreo').value=data.plantillaCorreo||baseTemplate;
   name('correoHabilitado').checked=!!data.correoHabilitado;
   name('whatsappHabilitado').checked=!!data.whatsappHabilitado;
   setChecks('days',data.diasAntes||[]);setChecks('hours',data.horasAntes||[]);
   providerState(data.proveedores);
   ready=true;save.disabled=false;setCustom(data.personalizacionCorreo===true);preview();
  }catch(err){if(!signal.aborted)notify(err.message,true);}
 }
 async function log(){
  if(busyLog)return;
  busyLog=true;refresh.disabled=true;
  logBody.innerHTML='<tr><td colspan="6">Consultando envíos…</td></tr>';
  logStatus.textContent='Consultando envíos…';
  try{
   const {items}=await api('/recordatorios/envios');
   if(signal.aborted)return;
   const data=Array.isArray(items)?items:[];
   logBody.innerHTML=data.length?data.map(row=>{
    const s=stateLabel[row.estado]||['Sin registro','neutral'];
    const channel=row.canal==='EMAIL'?'Correo electrónico':row.canal==='WHATSAPP'?'WhatsApp':row.canal;
    const slot=/^([DH])([123])$/.exec(row.ventana||'');
    const window=slot?slot[2]+' '+(slot[1]==='D'?(slot[2]==='1'?'día':'días'):(slot[2]==='1'?'hora':'horas'))+' antes':row.ventana;
    return '<tr><th scope="row">'+escape(row.paciente)+'</th><td>'+escape(localDate(row.fechaCita))+'</td><td>'+escape(channel)+'</td><td>'+escape(window)+'</td><td><span class="sr-badge sr-state-'+s[1]+'">'+s[0]+'</span></td><td>'+escape(attemptDate(row.creadoAt))+'</td></tr>';
   }).join(''):'<tr><td colspan="6">Todavía no hay recordatorios registrados.</td></tr>';
   logStatus.textContent=data.length+' registros';
  }catch(err){if(!signal.aborted){logBody.innerHTML='<tr><td colspan="6">'+escape(err.message)+'</td></tr>';logStatus.textContent=err.message;}}
  finally{if(!signal.aborted){busyLog=false;refresh.disabled=false;}}
 }
 async function submit(e){
  e.preventDefault();
  if(!ready||save.disabled)return;
  const diasAntes=list('days'),horasAntes=list('hours');
  if(!diasAntes.length||!horasAntes.length){root.querySelector('.sr-schedule').open=true;notify('Selecciona al menos un periodo en días y otro en horas.',true);return;}
  const body={nombreConsultorio:name('nombreConsultorio').value,direccionConsultorio:name('direccionConsultorio').value,
   horaEnvio:Number(name('horaEnvio').value),diasAntes,horasAntes,
   correoHabilitado:name('correoHabilitado').checked,whatsappHabilitado:name('whatsappHabilitado').checked};
  if(customSupported){
   const template=name('plantillaCorreo').value.trim();
   if(template&&template.length<10){notify('Escribe al menos 10 caracteres en el mensaje.',true);return;}
   body.plantillaCorreo=template===baseTemplate?'':template;
   body.whatsappContacto=name('whatsappContacto').value;
   body.urlUbicacion=name('urlUbicacion').value;
  }
  save.disabled=true;
  try{const result=await api('/recordatorios/configuracion',{method:'PATCH',body:JSON.stringify(body)});notify(result.mensaje);await config();}
  catch(err){notify(err.message,true);}
  finally{if(!signal.aborted)save.disabled=false;}
 }
 function click(e){
  const button=e.target.closest('button');if(!button||!root.contains(button))return;
  const marker=button.dataset.reminderMarker,command=button.dataset.reminderAction;
  if(marker){const edit=name('plantillaCorreo');if(edit.disabled)return;edit.setRangeText('{'+marker+'}',edit.selectionStart,edit.selectionEnd,'end');edit.focus();preview();return;}
  if(command==='reset'&&customSupported){name('plantillaCorreo').value=baseTemplate;preview();name('plantillaCorreo').focus();}
  if(command==='history'&&!dialog.open){trigger=button;dialog.showModal();$('sr-history-title').focus();log();}
  if(command==='refresh')log();
  if(command==='close')dialog.close();
 }
 on(form,'submit',submit);on(form,'input',preview);on(form,'change',preview);on(root,'click',click);
 on(dialog,'close',()=>{if(trigger?.isConnected)trigger.focus();});
 on(dialog,'pointerdown',e=>{startOutside=e.target===dialog;});
 on(dialog,'click',e=>{if(startOutside&&e.target===dialog)dialog.close();startOutside=false;});
 setCustom(false);
 const unmount=()=>{controller.abort();if(dialog.open)dialog.close();mounted.delete(root);};
 mounted.set(root,unmount);config();
 return unmount;
}
window.SSL_REMINDERS={mount};
document.addEventListener('DOMContentLoaded',()=>{if(!document.getElementById('app'))mount(document.querySelector('#sslRemindersView'));},{once:true});
})();