/* Alta real de citas Samantha: busca pacientes de MySQL y crea nuevos expedientes.
 * El doctor se guarda en citas.doctor (campo existente). */
(function(root){
 'use strict';
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','"':'&quot;'}[c]));
 let request=0;
 const find=(form,id)=>form.querySelector('#'+id);
 async function read(response){
  const data=await response.json().catch(()=>({}));
  if(!response.ok||data.ok===false)throw Error(data.mensaje||'Error HTTP '+response.status+' al consultar MySQL.');
  return data;
 }
 async function listPatients(form,apiBase,searchTerm){
  const id=++request;
  const target=find(form,'appointmentPatientMatches');
  if(!target)return;
  target.innerHTML='<p>Buscando en MySQL…</p>';
  try{
   const query=new URLSearchParams({buscar:searchTerm,pagina:'1',limite:'20'});
   const data=await read(await fetch(apiBase+'/pacientes?'+query,{headers:{Accept:'application/json'},credentials:'same-origin'}));
   if(id!==request||!form.isConnected)return;
   const rows=Array.isArray(data.items)?data.items:[];
   target.innerHTML=(rows.length?rows.map(p=>
     '<button type="button" class="ssl-appointment-match" data-patient-id="'+Number(p.idPaciente)+'" data-patient-name="'+esc(p.nombreCompleto)+'">'+
     '<strong>'+esc(p.nombreCompleto)+'</strong><small>'+esc([p.numeroExpediente,p.telefono].filter(Boolean).join(' · '))+'</small></button>'
   ).join(''):'<p class="ssl-appointment-no-matches">No hay coincidencias.</p>');
  }catch(e){
   if(id!==request||!form.isConnected)return;
   target.textContent='No fue posible consultar pacientes: '+e.message;
  }
 }
 function colorAppointmentTypes(select){
  if(!select||select.options.length<2)return;
  const picker=document.createElement('div');
  picker.className='ssl-type-picker';
  const trigger=document.createElement('button');
  trigger.type='button';trigger.className='ssl-type-trigger';trigger.id='appointmentTypeTrigger';
  trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-controls','appointmentTypeChoices');
  const label=select.labels[0];
  const row=(button,option)=>{
   const dot=document.createElement('span');dot.className='ssl-type-dot';dot.setAttribute('aria-hidden','true');
   const caption=document.createElement('span');caption.textContent=option.label;
   button.replaceChildren(dot,caption);
   button.dataset.appointmentCategory=option.value;
  };
  const menu=document.createElement('div');menu.id='appointmentTypeChoices';menu.className='ssl-type-menu';
  menu.setAttribute('role','group');menu.setAttribute('aria-label','Tipos de cita');menu.hidden=true;
  const close=(focus=false)=>{menu.hidden=true;trigger.setAttribute('aria-expanded','false');if(focus)trigger.focus();};
  const choices=Array.from(select.options,option=>{
   const button=document.createElement('button');button.type='button';button.className='ssl-type-choice';
   row(button,option);
   button.addEventListener('click',()=>{
    select.value=option.value;select.dispatchEvent(new Event('change',{bubbles:true}));close(true);
   });
   menu.append(button);return button;
  });
  const update=()=>{
   const option=select.selectedOptions[0];if(!option)return;
   row(trigger,option);
   trigger.setAttribute('aria-label','Tipo de cita: '+option.label);
   choices.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.appointmentCategory===option.value)));
  };
  const open=()=>{
   menu.hidden=false;trigger.setAttribute('aria-expanded','true');
   (choices[select.selectedIndex]||choices[0]).focus();
  };
  trigger.addEventListener('click',()=>menu.hidden?open():close());
  picker.addEventListener('focusout',event=>{if(event.relatedTarget&&!picker.contains(event.relatedTarget))close();});
  select.form.addEventListener('click',event=>{if(!picker.contains(event.target))close();});
  picker.addEventListener('keydown',event=>{
   if(event.key==='Escape'&&!menu.hidden){event.preventDefault();event.stopPropagation();close(true);return;}
   if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
   event.preventDefault();
   if(menu.hidden){open();return;}
   const i=choices.indexOf(document.activeElement);
   const j=event.key==='Home'?0:event.key==='End'?choices.length-1:(i+(event.key==='ArrowDown'?1:-1)+choices.length)%choices.length;
   choices[j].focus();
  });
  select.addEventListener('change',update);
  picker.append(trigger,menu);select.after(picker);select.hidden=true;
  if(label)label.htmlFor=trigger.id;
  update();
 }
 function setup({form,apiBase}){
  if(!form||form.dataset.appointmentBound)return;
  form.dataset.appointmentBound='1';form.dataset.flow='appointment';form.dataset.apiBase=apiBase;
  const patient=find(form,'appointmentPatientName');
  const hidden=find(form,'appointmentPatientId');
  const results=find(form,'appointmentPatientMatches');
  const newFields=find(form,'appointmentNewPatientFields');
  const note=find(form,'appointmentPatientNotice');
  const setNotice=message=>{if(note)note.textContent=message};
  const toggle=find(form,'appointmentNewPatientToggle');
  let timer;
  const showNew=show=>{
   newFields.hidden=!show;
   toggle.setAttribute('aria-expanded',String(show));
   toggle.textContent=show?'Buscar paciente':'＋ Paciente nuevo';
   Array.from(newFields.querySelectorAll('input')).forEach(field=>{field.disabled=!show;});
   patient.required=!show;
   patient.readOnly=show;
   find(form,'appointmentNewGivenNames').required=show;
  };
  showNew(false);
  patient.addEventListener('input',()=>{
   hidden.value='';
   ++request;
   clearTimeout(timer);
   results.replaceChildren();
   if(patient.value.trim().length<2)return;
   timer=setTimeout(()=>listPatients(form,apiBase,patient.value.trim()),230);
  });
  toggle.addEventListener('click',()=>{
   const opening=newFields.hidden;
   const previousQuery=hidden.value?'':patient.value.trim();
   ++request;clearTimeout(timer);results.replaceChildren();
   hidden.value='';
   showNew(opening);
   if(opening){
    const name=find(form,'appointmentNewGivenNames');
    if(!name.value)name.value=previousQuery;
    name.focus();
    setNotice('El expediente se creará al guardar la cita.');
   }else{
    patient.focus();
    setNotice('Selecciona un paciente o registra uno nuevo.');
    if(patient.value.trim().length>=2)listPatients(form,apiBase,patient.value.trim());
   }
  });
  results.addEventListener('click',event=>{
   const row=event.target.closest('[data-patient-id]');
   if(!row)return;
   hidden.value=row.dataset.patientId;
   patient.value=row.dataset.patientName;
   showNew(false);
   results.replaceChildren();
   setNotice('Paciente seleccionado. La cita quedará vinculada a su expediente.');
  });
  const type=find(form,'appointmentType');
  const setType=()=>{type.dataset.appointmentCategory=type.value;};
  type.addEventListener('change',setType);
  setType();
  colorAppointmentTypes(type);
  const doctor=find(form,'appointmentDoctor');
  if(doctor){
   fetch(apiBase+'/clinica/doctores',{credentials:'same-origin'})
    .then(read).then(data=>{
     if(!form.isConnected)return;
     const datalist=find(form,'appointmentDoctorSuggestions');
     if(datalist)datalist.innerHTML=(data.doctores||[]).map(name=>'<option value="'+esc(name)+'"></option>').join('');
    }).catch(()=>{}); // Se puede escribir un doctor aunque todavía no existan citas previas.
  }
 }
 async function save({form,apiBase}){
  const fields=Object.fromEntries(new FormData(form));
  const patientId=Number(fields.idPaciente);
  const firstName=String(fields.nuevoNombre||'').trim();
  const lastName=String(fields.nuevoApellido||'').trim();
  const newPatient=!find(form,'appointmentNewPatientFields').hidden;
  if(!patientId&&!newPatient)throw Error('Selecciona un paciente de los resultados o pulsa Paciente nuevo.');
  if(newPatient&&!firstName)throw Error('Escribe el nombre del paciente nuevo.');
  if(!String(fields.doctor||'').trim())throw Error('Selecciona o escribe el doctor responsable de la cita.');
  if(!fields.date||!fields.time)throw Error('Selecciona fecha y hora para la cita.');
  const body={
   ...(newPatient ? {nuevoPaciente:{nombres:firstName,apellidoPaterno:lastName,telefono:String(fields.nuevoTelefono||'').trim(),correo:String(fields.nuevoCorreo||'').trim()}} : {idPaciente:patientId}),
   fecha:String(fields.date||''),hora:String(fields.time||''),
   tratamiento:String(fields.treatment||''),duracionMinutos:Number(fields.duration),
   doctor:String(fields.doctor||'').trim(),tipoCita:String(fields.appointmentType||'general'),
   silla:String(fields.chair||''),notaRoja:String(fields.notes||'').trim()
  };
  const response=await fetch(apiBase+'/clinica/citas',{
   method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',
   body:JSON.stringify(body)
  });
  return read(response);
 }
 root.SamanthaAppointmentFlow={setup,save};
})(window);
