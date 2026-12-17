/* Editor compartido entre Recetas PDF y el expediente clínico. */
(function(){
'use strict';
const colors=['#342b40','#695080','#a43860','#a35a20','#167451','#265bb0','#a982af'],sizes=[9,11,14,17];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const trash='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m5 4v6m4-6v6"/></svg>';
const day=()=>{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return ['year','month','day'].map(k=>p.find(x=>x.type===k).value).join('-');};
const dateLabel=v=>String(v||'').slice(0,10).split('-').reverse().join('/');
const savedDate=r=>r.fecha?dateLabel(r.fecha):r.creadoAt?new Intl.DateTimeFormat('es-MX',{timeZone:'America/Mexico_City',dateStyle:'short'}).format(new Date(r.creadoAt)):'—';
const ageAt=(birth,today)=>{const b=String(birth||'').split('-').map(Number),r=today.split('-').map(Number);if(b.length!==3||!b.every(Number.isFinite)||!birth)return '';const dt=new Date(Date.UTC(b[0],b[1]-1,b[2]));if(dt.getUTCFullYear()!==b[0]||dt.getUTCMonth()+1!==b[1]||dt.getUTCDate()!==b[2])return '';const days=(Date.UTC(r[0],r[1]-1,r[2])-Date.UTC(b[0],b[1]-1,b[2]))/86400000;if(days<0)return '';const m=(r[0]-b[0])*12+r[1]-b[1]-(r[2]<b[2]?1:0);if(m<1)return days+' '+(days===1?'día':'días');if(m<12)return m+' '+(m===1?'mes':'meses');const y=Math.floor(m/12);return y+' '+(y===1?'año':'años');};
const base={bold:false,italic:false,underline:false,size:11,color:colors[0]};
function styleOf(n,editor){
 const s=getComputedStyle(n);let underline=false;
 for(let el=n;el&&editor.contains(el);el=el.parentElement)if(getComputedStyle(el).textDecorationLine.includes('underline'))underline=true;
 const rgb=s.color.match(/\d+/g);const hex=rgb&&rgb.length>=3?'#'+rgb.slice(0,3).map(x=>Number(x).toString(16).padStart(2,'0')).join(''):colors[0];
 const pt=parseFloat(s.fontSize)*.75;const size=sizes.reduce((a,b)=>Math.abs(a-pt)<=Math.abs(b-pt)?a:b);
 return {bold:Number(s.fontWeight)>=600||s.fontWeight==='bold',italic:s.fontStyle==='italic'||s.fontStyle==='oblique',underline,size,color:colors.includes(hex)?hex:colors[0]};
}
function blocksOf(editor){
 const blocks=[];let line=[];
 function flush(force=false){if(line.length||force)blocks.push(line);line=[];}
 function add(text,style){const parts=text.replace(/\u00a0/g,' ').replace(/\r\n?/g,'\n').split('\n');parts.forEach((t,i)=>{if(i)flush(true);if(t)line.push({text:t,...style});});}
 function walk(n){
  if(n.nodeType===3){add(n.nodeValue,styleOf(n.parentElement,editor));return;}
  if(n.nodeType!==1)return;const tag=n.tagName;
  if(tag==='BR'){flush(true);return;}
  if(tag==='UL'||tag==='OL'){flush();let index=0;for(const li of n.children){if(li.tagName!=='LI')continue;add(tag==='UL'?'• ':(++index)+'. ',base);for(const ch of li.childNodes)walk(ch);flush(true);}return;}
  const block=['DIV','P','LI'].includes(tag)&&n!==editor;
  if(block)flush();for(const ch of n.childNodes)walk(ch);if(block)flush();
 }
 for(const n of editor.childNodes)walk(n);flush();
 return blocks.length?blocks:[[]];
}
function span(run){const el=document.createElement('span');el.textContent=run.text;el.style.color=colors.includes(run.color)?run.color:colors[0];el.style.fontSize=(sizes.includes(run.size)?run.size:11)+'pt';el.style.fontWeight=run.bold?'700':'400';el.style.fontStyle=run.italic?'italic':'normal';el.style.textDecoration=run.underline?'underline':'none';return el;}
function fill(target,blocks,asEditor=false){
 target.replaceChildren();let list=null;
 for(const block of blocks||[]){
  const first=block[0],marker=asEditor&&first?.text.match(/^(• |\d+\. )/);
  let row;
  if(marker){
   const tag=marker[0]==='• '?'UL':'OL';
   if(!list||list.tagName!==tag){list=document.createElement(tag);target.append(list);}
   row=document.createElement('li');list.append(row);
   const rest=first.text.slice(marker[0].length);if(rest)row.append(span({...first,text:rest}));
   for(const r of block.slice(1))row.append(span(r));
  }else{
   list=null;row=document.createElement('div');target.append(row);for(const r of block)row.append(span(r));
  }
  if(!row.childNodes.length)row.append(document.createElement('br'));
 }
}
const diagnoses=['Caries dental','Pulpitis reversible','Pulpitis irreversible','Necrosis pulpar','Gingivitis','Periodontitis','Absceso dental','Pericoronitis','Hipersensibilidad dentinaria','Fractura dental','Bruxismo','Maloclusión','Alveolitis seca','Traumatismo dental'];
function toolbar(){return '<div class="ssl-rx-toolbar" role="toolbar" aria-label="Formato del texto">'+
 [['bold','<b>B</b>','Negrita'],['italic','<i>I</i>','Cursiva'],['underline','<u>U</u>','Subrayar']].map(([c,t,l])=>'<button type="button" data-command="'+c+'" aria-label="'+l+'" title="'+l+'" aria-pressed="false">'+t+'</button>').join('')+
 '<select data-rx-size aria-label="Tamaño de texto"><option value="2">Pequeño</option><option value="3" selected>Texto normal</option><option value="4">Grande</option><option value="5">Muy grande</option></select><span class="ssl-rx-color-label">Color</span>'+
 colors.map(c=>'<button class="ssl-rx-swatch" type="button" data-command="foreColor" data-value="'+c+'" style="--swatch:'+c+'" title="Color '+c+'" aria-label="Color '+c+'"></button>').join('')+
 '<button type="button" data-command="insertUnorderedList" title="Viñetas" aria-label="Viñetas" aria-pressed="false">•☰</button><button type="button" data-command="insertOrderedList" title="Numeración" aria-label="Numeración" aria-pressed="false">1☰</button><button type="button" data-command="removeFormat">Quitar estilo</button></div>';}
function composer(key,fixed){
 return '<form id="'+key+'-form" class="ssl-rx-form" autocomplete="off"><div class="ssl-rx-fields">'+
 (fixed?'<label>Nombre del paciente<input data-rx-name readonly></label>':'<div class="ssl-rx-pick"><label for="'+key+'-patient">Nombre del paciente</label><div class="ssl-rx-lov-control"><input id="'+key+'-patient" data-rx-search role="combobox" aria-autocomplete="list" aria-controls="'+key+'-options" aria-expanded="false" placeholder="Busca y selecciona un paciente" required><button type="button" data-rx-toggle aria-label="Mostrar pacientes" aria-expanded="false" aria-controls="'+key+'-options" tabindex="-1"><svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m5 8 5 5 5-5"/></svg></button></div><div class="ssl-rx-lov-pop" data-rx-options id="'+key+'-options" role="listbox" hidden></div></div>')+
 '<label>Fecha<input data-rx-date type="date" readonly></label><label>Edad<input data-rx-age readonly placeholder="Edad calculada"></label><div class="ssl-rx-pick"><label for="'+key+'-diagnosis">Diagnóstico (opcional)</label><div class="ssl-rx-lov-control"><input id="'+key+'-diagnosis" name="diagnostico" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="'+key+'-dx" maxlength="150" placeholder="Selecciona o escribe un diagnóstico"><button type="button" data-rx-dx-toggle aria-label="Mostrar diagnósticos" aria-controls="'+key+'-dx" aria-expanded="false" tabindex="-1"><svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m5 8 5 5 5-5"/></svg></button></div><div id="'+key+'-dx" class="ssl-rx-lov-pop" data-rx-dx-options role="listbox" hidden></div></div>'+
 '</div>'+
 '<div class="ssl-rx-content-heading"><label class="ssl-rx-label">Medicamentos e indicaciones</label><span>Texto libre</span></div><div class="ssl-rx-grid"><div><div class="ssl-rx-rich">'+toolbar()+'<div data-rx-body contenteditable="true" role="textbox" aria-label="Medicamentos e indicaciones" aria-multiline="true" data-placeholder="Escribe los medicamentos, dosis e indicaciones…"></div></div></div>'+
 '<section class="ssl-rx-preview"><div class="ssl-rx-preview-head"><div><h3>Vista previa de la receta</h3><p>Formato horizontal</p></div><button type="button" data-rx-pdf>Actualizar</button></div><div class="ssl-rx-paper"><div class="ssl-rx-letter"><span>S</span><div><strong>Samantha’s Studio Lab</strong><small>CONSULTORIO DENTAL / RECETA CLÍNICA</small></div></div><div data-rx-meta></div><hr><b>Medicamentos e indicaciones</b><div data-rx-preview-body></div><div class="ssl-rx-sign" data-rx-sign></div><small class="ssl-rx-footer">Revisar y firmar antes de entregar.</small></div></section></div>'+
 '<details class="ssl-rx-professional"'+(key==='ssl-edit'?' open':'')+'><summary>Datos del profesional y cédula</summary><div class="ssl-rx-fields"><label>Nombre del profesional<input name="profesional" maxlength="160"></label><label>Cédula profesional<input name="cedula" maxlength="60"></label></div></details><div class="ssl-rx-composer-footer"><p data-rx-status role="status" class="ssl-rx-status"></p><small>Revisa y firma la receta antes de entregarla.</small></div>'+(key==='ssl-edit'?'<div class="ssl-rx-actions"><button type="button" data-rx-cancel>Cancelar</button><button type="submit" class="ssl-rx-primary" disabled>Guardar cambios y descargar PDF</button></div>':'')+'</form>';
}
// Confirmaciones privadas de Recetas: foco seguro, Escape y restauración del foco.
function mountConfirmation(root){
 const dialog=root.querySelector('[data-rx-confirm]'),cancel=dialog.querySelector('[data-rx-confirm-cancel]'),accept=dialog.querySelector('[data-rx-confirm-accept]');
 let pending=null,opener=null;
 function settle(value){
  if(!pending)return;const resolve=pending,previous=opener;pending=null;opener=null;
  if(previous?.isConnected)previous.focus({preventScroll:true});resolve(value);
 }
 function close(value){if(dialog.open)dialog.close(value?'accept':'cancel');}
 dialog.addEventListener('close',()=>settle(dialog.returnValue==='accept'));
 dialog.addEventListener('cancel',e=>{e.preventDefault();close(false);});
 cancel.addEventListener('click',()=>close(false));
 dialog.querySelector('[data-rx-confirm-close]').addEventListener('click',()=>close(false));
 accept.addEventListener('click',()=>close(true));
 return {
  ask({title,description,action,kind='neutral',cancelLabel='Cancelar'}){
   if(pending||!dialog.isConnected)return Promise.resolve(false);
   dialog.querySelector('[data-rx-confirm-title]').textContent=title;
   dialog.querySelector('[data-rx-confirm-description]').textContent=description;
   accept.textContent=action;cancel.textContent=cancelLabel;dialog.dataset.kind=kind;dialog.returnValue='';opener=document.activeElement;
   return new Promise(resolve=>{pending=resolve;try{dialog.showModal();cancel.focus({preventScroll:true});}catch{settle(false);}});
  },
  dispose(){if(dialog.open)dialog.close('cancel');settle(false);}
 };
}
function signatureMarkup(){return '<dialog class="ssl-rx-signature-dialog" data-rx-signature-dialog aria-labelledby="ssl-rx-signature-title"><div class="ssl-rx-signature-inner"><button type="button" data-rx-signature-close class="ssl-rx-confirm-close" aria-label="Cerrar">×</button><span class="ssl-rx-signature-icon" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="m14 5 5 5M4 20l4-1 12-12a2.8 2.8 0 0 0-4-4L4 15l-1 5Zm8 0h9"/></svg></span><h2 id="ssl-rx-signature-title">Registrar firma</h2><p>Dibuja tu firma con el dedo, mouse o touchpad. Se aplicará a tus recetas cuando tu firma esté activa.</p><div class="ssl-rx-signature-fields"><label>Nombre del profesional<input data-rx-signature-name maxlength="160" autocomplete="off"></label><label>Cédula profesional<input data-rx-signature-license maxlength="60" autocomplete="off"></label><label>Clave personal<input data-rx-signature-key type="password" minlength="8" maxlength="128" autocomplete="off" placeholder="Mínimo 8 caracteres"></label></div><div class="ssl-rx-signature-pad"><canvas data-rx-signature-pad width="1280" height="480" aria-label="Dibuja tu firma"></canvas><span data-rx-signature-placeholder>Firme aquí</span></div><div class="ssl-rx-signature-tools"><button type="button" data-rx-signature-undo>Deshacer</button><button type="button" data-rx-signature-clear>Limpiar</button></div><label class="ssl-rx-signature-consent"><input type="checkbox" data-rx-signature-consent>Confirmo que es mi firma y autorizo su uso en mis recetas.</label><p data-rx-signature-status role="status" aria-live="polite"></p><div class="ssl-rx-signature-actions"><button type="button" data-rx-signature-activate>Activar firma existente</button><button type="button" data-rx-signature-save class="ssl-rx-primary" disabled>Guardar firma</button><button type="button" data-rx-signature-lock>Bloquear firma</button><button type="button" data-rx-signature-cancel>Cancelar</button></div></div></dialog>';}
function drawSignaturePreview(host,strokes){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 640 240');svg.setAttribute('class','ssl-rx-signature-preview');svg.setAttribute('aria-label','Firma registrada');
 for(const line of strokes){const p=document.createElementNS(ns,'polyline');p.setAttribute('points',line.map(([x,y])=>(x*640)+','+(y*240)).join(' '));p.setAttribute('fill','none');p.setAttribute('stroke','#342b40');p.setAttribute('stroke-width','3');p.setAttribute('stroke-linecap','round');p.setAttribute('stroke-linejoin','round');svg.append(p);}host.prepend(svg);
}
function mountSignature(root,api,live,onChange){
 const $=s=>root.querySelector('[data-rx-signature-'+s+']'),dialog=$('dialog'),pad=$('pad'),ctx=pad.getContext('2d'),key=$('key'),name=$('name'),license=$('license'),consent=$('consent');
 let active=null,ready=false,strokes=[],pointer=null,busy=false;
 const status=(s,error=false)=>{$('status').textContent=s;$('status').classList.toggle('error',error);};
 function render(){
  ctx.clearRect(0,0,pad.width,pad.height);ctx.strokeStyle='#342b40';ctx.lineWidth=5;ctx.lineCap='round';ctx.lineJoin='round';
  for(const line of strokes){ctx.beginPath();ctx.moveTo(line[0][0]*pad.width,line[0][1]*pad.height);for(const [x,y] of line.slice(1))ctx.lineTo(x*pad.width,y*pad.height);if(line.length===1)ctx.lineTo(line[0][0]*pad.width+.1,line[0][1]*pad.height);ctx.stroke();}
  const all=strokes.flat(),valid=all.length>1&&all.some(p=>Math.hypot(p[0]-all[0][0],p[1]-all[0][1])>.02);
  $('placeholder').hidden=strokes.length>0;$('save').disabled=busy||!valid||!consent.checked;$('undo').disabled=busy||!strokes.length;$('clear').disabled=busy||!strokes.length;
  for(const s of ['activate','lock','cancel','close'])$(s).disabled=busy;
 }
 function point(e){const rect=pad.getBoundingClientRect(),clamp=n=>Math.round(Math.max(0,Math.min(1,n))*10000)/10000;return [clamp((e.clientX-rect.left)/rect.width),clamp((e.clientY-rect.top)/rect.height)];}
 pad.onpointerdown=e=>{if(busy||pointer!==null||e.button!==0||strokes.length>=100||strokes.flat().length>=5000)return;e.preventDefault();pointer=e.pointerId;pad.setPointerCapture(pointer);strokes.push([point(e)]);render();};
 pad.onpointermove=e=>{if(pointer!==e.pointerId||busy)return;e.preventDefault();const p=point(e),last=strokes.at(-1).at(-1);if(strokes.flat().length<5000&&Math.hypot(p[0]-last[0],p[1]-last[1])>=.0015){strokes.at(-1).push(p);render();}};
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(ev,e=>{if(pointer===e.pointerId){pointer=null;render();}});
 $('undo').onclick=()=>{if(!busy){strokes.pop();render();}};$('clear').onclick=()=>{if(!busy){strokes=[];render();}};consent.onchange=render;
 for(const input of [name,license])input.addEventListener('input',()=>{strokes=[];consent.checked=false;pointer=null;render();});
 function close(){if(!busy&&dialog.open)dialog.close();}
 $('close').onclick=close;$('cancel').onclick=close;dialog.addEventListener('cancel',e=>{e.preventDefault();close();});dialog.addEventListener('close',()=>{key.value='';strokes=[];consent.checked=false;pointer=null;});
 async function load(){try{const data=await api('/recetas/firma');if(!live())return;const changed=active?.version!==data.firma?.version;active=data.firma;ready=true;onChange(null,changed);}catch(e){ready=false;if(live())onChange(e.message);}}
 $('open').onclick=async()=>{if(busy||dialog.open)return;await load();if(!live()||dialog.open)return;const form=root.querySelector('.ssl-rx-composer form');name.value=active?.profesional||form.querySelector('[name=profesional]').value;license.value=active?.cedula||form.querySelector('[name=cedula]').value;key.value='';strokes=active?active.strokes.map(l=>l.map(p=>[...p])):[];consent.checked=false;status(active?'Firma activa. Puedes bloquearla al terminar.':'Registra tu firma o activa una existente con tu clave personal.');render();dialog.showModal();};
 async function submit(mode){
  if(busy)return;busy=true;render();status('Procesando…');
  try{const payload={profesional:name.value,cedula:license.value,clave:key.value,...(mode==='save'?{strokes,consent:consent.checked}:{})};
   const data=await api('/recetas/firma'+(mode==='save'?'':mode==='lock'?'/bloquear':'/activar'),{method:mode==='save'?'PUT':'POST',body:JSON.stringify(mode==='lock'?{}:payload)});
   if(!live())return;active=data.firma||null;ready=true;busy=false;dialog.close();onChange();
  }catch(e){status(e.message,true);}finally{busy=false;key.value='';if(dialog.open)render();}
 }
 $('save').onclick=()=>submit('save');$('activate').onclick=()=>submit('activate');$('lock').onclick=()=>submit('lock');
 return {load,get active(){return active;},get ready(){return ready;},disable(v){$('open').disabled=v;}};
}
async function show(context){
 const {api,patientId,API_URL}=context,host=context.host||document.getElementById('phView');if(!host)return;
 const fixed=Boolean(patientId);
 host.innerHTML='<div class="ssl-rx-workspace"><aside class="ssl-rx-panel ssl-rx-history"><header><div><h2>Recetas guardadas</h2><p class="ssl-rx-note">Consulta, imprime y edita recetas anteriores.</p></div><span data-rx-count>0</span></header><label>Buscar recetas<span class="ssl-rx-search-control"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg><input type="search" data-rx-filter placeholder="Buscar receta o folio…"></span></label><div data-rx-list></div><div class="ssl-rx-pages"><button type="button" data-rx-prev>‹ Anterior</button><small data-rx-page>1 / 1</small><button type="button" data-rx-next>Siguiente ›</button></div></aside><section class="ssl-rx-panel ssl-rx-composer"><header class="ssl-rx-composer-header"><div><small>NUEVO DOCUMENTO</small><h2>Redactar receta</h2><p class="ssl-rx-note">Escribe los medicamentos, dosis e indicaciones de la receta.</p></div><div class="ssl-rx-composer-actions"><button type="button" data-rx-signature-open aria-haspopup="dialog" class="ssl-rx-signature-trigger"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m14 5 5 5M4 20l4-1 12-12a2.8 2.8 0 0 0-4-4L4 15l-1 5Zm8 0h9"/></svg>Registrar firma</button><button type="button" data-rx-clear>Limpiar</button><button type="submit" form="ssl-new-form" class="ssl-rx-primary" disabled>Guardar y descargar PDF</button></div></header>'+composer('ssl-new',fixed)+'</section>'+
 '<dialog class="ssl-rx-modal" data-rx-edit><header><h2>Editar receta</h2><button type="button" class="ssl-rx-close" data-rx-close aria-label="Cerrar edición">×</button></header><div data-rx-edit-content></div></dialog>'+
 '<dialog class="ssl-rx-modal ssl-rx-pdfmodal" data-rx-view><header><h2>Vista previa de receta</h2><button type="button" class="ssl-rx-close" data-rx-close-pdf aria-label="Cerrar PDF">×</button></header><div class="ssl-rx-actions"><button type="button" data-rx-print>Imprimir</button><a data-rx-download>Descargar PDF</a></div><iframe title="Vista previa de receta PDF"></iframe></dialog>'+
 '<dialog class="ssl-rx-confirm" data-rx-confirm aria-labelledby="ssl-rx-confirm-title" aria-describedby="ssl-rx-confirm-description"><div class="ssl-rx-confirm-inner"><button type="button" class="ssl-rx-confirm-close" data-rx-confirm-close aria-label="Cerrar confirmación">×</button><span class="ssl-rx-confirm-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 8v4m0 4h.01"/><circle cx="12" cy="12" r="9"/></svg></span><h2 id="ssl-rx-confirm-title" data-rx-confirm-title></h2><p id="ssl-rx-confirm-description" data-rx-confirm-description></p><div class="ssl-rx-confirm-actions"><button type="button" data-rx-confirm-cancel autofocus>Cancelar</button><button type="button" class="ssl-rx-primary" data-rx-confirm-accept></button></div></div></dialog>'+signatureMarkup()+'</div>';
 const root=host.querySelector('.ssl-rx-workspace'),$=s=>root.querySelector(s),live=()=>host.contains(root)&&root.isConnected;
 const confirmation=mountConfirmation(root);
 const list=$('[data-rx-list]'),filter=$('[data-rx-filter]'),edit=$('[data-rx-edit]'),viewer=$('[data-rx-view]'),frame=viewer.querySelector('iframe');
 let page=1,pages=1,seq=0,timer,editForm=null,pdfUrl=null,pdfSeq=0,editingLoading=false,newForm=null;
 const signature=mountSignature(root,api,live,(error,changed=true)=>{if(error){newForm?.update();editForm?.update();notify(error,true);return;}if(changed)newForm?.applySignature();else newForm?.update();editForm?.update();});
 const media=matchMedia('(max-width:760px)');
 function notify(s,error=false){if(context.notify)context.notify(s,error);else{const n=$('.ssl-rx-composer [data-rx-status]');if(n){n.textContent=s;n.classList.toggle('error',error);}}}
 async function pdfBlob(path,payload){
  const errors=window.SamanthaRequestErrors;let response;
  try{response=await fetch(API_URL+path,{credentials:'same-origin',cache:'no-store',...(payload?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{})});}catch(_){throw errors.networkError();}
  return errors.expectBlob(response,['application/pdf']);
 }
 function releasePdf(){pdfSeq++;frame.removeAttribute('src');if(pdfUrl)URL.revokeObjectURL(pdfUrl);pdfUrl=null;}
 viewer.addEventListener('close',releasePdf);$('[data-rx-close-pdf]').onclick=()=>viewer.close();
 $('[data-rx-print]').onclick=()=>{if(pdfUrl)try{frame.contentWindow.print();}catch(_){window.open(pdfUrl,'_blank','noopener,noreferrer');}};
 async function openPdf(path,name,payload,printing=false){
  const ticket=++pdfSeq,blob=await pdfBlob(path,payload);
  if(!live()||ticket!==pdfSeq)return;
  if(pdfUrl)URL.revokeObjectURL(pdfUrl);pdfUrl=URL.createObjectURL(blob);frame.src=pdfUrl;
  const a=$('[data-rx-download]');a.href=pdfUrl;a.download=name+'.pdf';if(!viewer.open)viewer.showModal();if(printing)$('[data-rx-print]').focus();
 }
 async function downloadSaved(r){const blob=await pdfBlob('/recetas/'+r.idReceta+'/pdf');if(!live())return;const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=r.folio+'.pdf';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
 async function load(){
  const ticket=++seq,size=media.matches?3:5;list.innerHTML='<p class="ssl-rx-note" role="status">Consultando recetas…</p>';$('[data-rx-prev]').disabled=true;$('[data-rx-next]').disabled=true;
  try{
   const data=await api('/recetas'+(fixed?'/pacientes/'+patientId:'')+'?'+new URLSearchParams({q:filter.value.trim(),page:String(page),size:String(size)}));
   if(!live()||ticket!==seq)return;
   page=data.page;pages=data.pages;$('[data-rx-count]').textContent=data.total;$('[data-rx-page]').textContent='Página '+page+' / '+pages;
   list.innerHTML=data.items.map(r=>'<article><strong>'+esc(r.paciente)+'</strong><small>'+esc(r.folio)+' · '+esc(savedDate(r))+'</small><p>'+esc(r.diagnostico||r.titulo)+'</p><div class="ssl-rx-card-actions"><button type="button" data-action="view" data-id="'+Number(r.idReceta)+'">Ver receta</button><button type="button" data-action="print" data-id="'+Number(r.idReceta)+'">Imprimir</button><button type="button" data-action="edit" data-id="'+Number(r.idReceta)+'">Editar</button><button type="button" class="ssl-rx-trash" data-action="delete" data-id="'+Number(r.idReceta)+'" aria-label="Eliminar receta" title="Eliminar">'+trash+'</button></div></article>').join('')||'<p>No hay recetas guardadas.</p>';
   list.onclick=async e=>{const b=e.target.closest('button[data-action]');if(!b||b.disabled)return;const r=data.items.find(x=>String(x.idReceta)===b.dataset.id);if(!r)return;b.disabled=true;
    try{if(b.dataset.action==='view'||b.dataset.action==='print')await openPdf('/recetas/'+r.idReceta+'/pdf',r.folio,null,b.dataset.action==='print');
    else if(b.dataset.action==='edit')await openEdit(r);
    else if(await confirmation.ask({title:'¿Eliminar receta?',description:'La receta '+r.folio+' se eliminará del expediente y del historial.',action:'Eliminar receta',kind:'danger'})&&live()){await api('/recetas/'+r.idReceta,{method:'DELETE'});await load();notify('Receta eliminada.');}}
    catch(err){notify(err.message,true);}finally{b.disabled=false;}
   };
   $('[data-rx-prev]').disabled=page<=1;$('[data-rx-next]').disabled=page>=pages;
  }catch(e){if(live()&&ticket===seq){$('[data-rx-count]').textContent='—';list.replaceChildren();const note=document.createElement('p');note.className='ssl-rx-history-error';note.setAttribute('role','alert');note.textContent='No se pudieron consultar las recetas. '+e.message;const retry=document.createElement('button');retry.type='button';retry.textContent='Reintentar';retry.onclick=load;list.append(note,retry);}}
 }
 filter.oninput=()=>{page=1;seq++;clearTimeout(timer);timer=setTimeout(load,250);};
 $('[data-rx-prev]').onclick=()=>{if(page>1){page--;load();}};$('[data-rx-next]').onclick=()=>{if(page<pages){page++;load();}};
 const resize=()=>{page=1;load();};media.addEventListener('change',resize);
 let disposed=false;
 const dispose=()=>{if(disposed)return;disposed=true;observer.disconnect();media.removeEventListener('change',resize);clearTimeout(timer);confirmation.dispose();releasePdf();};
 const observer=new MutationObserver(()=>{if(!live())dispose();});
 observer.observe(host,{childList:true});if(host.parentNode)observer.observe(host.parentNode,{childList:true});
 function bindForm(form,initial=null){
  const f=s=>form.querySelector(s),body=f('[data-rx-body]'),submit=initial?f('[type=submit]'):$('[form="ssl-new-form"]'),clear=initial?null:$('[data-rx-clear]'),status=f('[data-rx-status]'),bar=f('.ssl-rx-toolbar');
  let selected=initial,selection=null,busy=false,patientSeq=0,searchTimer,searchSeq=0;
  function note(s,error=false){status.textContent=s;status.classList.toggle('error',error);}
  function saveSelection(){const s=getSelection();if(s?.rangeCount&&body.contains(s.anchorNode)&&body.contains(s.focusNode))selection=s.getRangeAt(0).cloneRange();}
  function toolbarState(){saveSelection();for(const b of bar.querySelectorAll('[aria-pressed]'))b.setAttribute('aria-pressed',String(document.queryCommandState(b.dataset.command)));}
  function command(c,v){if(busy)return;saveSelection();body.focus();if(selection&&body.contains(selection.startContainer)&&body.contains(selection.endContainer)){const s=getSelection();s.removeAllRanges();s.addRange(selection);}document.execCommand(c,false,v||null);toolbarState();update();}
  bar.addEventListener('pointerdown',e=>{saveSelection();if(e.target.closest('button'))e.preventDefault();});
  bar.addEventListener('click',e=>{const b=e.target.closest('[data-command]');if(b)command(b.dataset.command,b.dataset.value);});
  f('[data-rx-size]').onchange=e=>command('fontSize',e.target.value);
  body.addEventListener('keyup',toolbarState);body.addEventListener('mouseup',toolbarState);body.addEventListener('touchend',saveSelection);
  body.addEventListener('paste',e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain').slice(0,Math.max(0,12000-body.textContent.length)));update();});
  function update(){
   const today=day();f('[data-rx-date]').value=today;f('[data-rx-age]').value=selected?ageAt(selected.nacimiento,today):'';
   if(f('[data-rx-name]'))f('[data-rx-name]').value=selected?.paciente||'';
   const meta=f('[data-rx-meta]');meta.replaceChildren();
   const fields=[['Paciente',selected?.paciente],['Edad',f('[data-rx-age]').value],['Fecha',dateLabel(today)],['Folio',initial?.folio||'Al guardar'],['Diagnóstico',f('[name=diagnostico]').value]];
   for(const [k,v] of fields){if(!v&&k==='Diagnóstico')continue;const d=document.createElement('div'),b=document.createElement('b');b.textContent=k+'  ';d.append(b,document.createTextNode(v||'—'));meta.append(d);}
   fill(f('[data-rx-preview-body]'),blocksOf(body));
   const active=signature.active;
   const matches=active&&f('[name=cedula]').value.trim().toUpperCase().replace(/\s+/g,'')===active.cedula&&f('[name=profesional]').value.trim().toLocaleLowerCase('es-MX')===active.profesional.trim().toLocaleLowerCase('es-MX');
   f('[data-rx-sign]').textContent=(f('[name=profesional]').value||'Nombre y firma del profesional')+'\n'+(f('[name=cedula]').value?'Cédula profesional: '+f('[name=cedula]').value:'Cédula profesional: __________________');
   if(matches)drawSignaturePreview(f('[data-rx-sign]'),active.strokes);
   const ok=Boolean(signature.ready&&selected&&f('[data-rx-age]').value&&body.textContent.trim()&&body.textContent.length<=12000);
   submit.disabled=busy||!ok;f('[data-rx-pdf]').disabled=busy||!ok;
  }
  form.addEventListener('input',update);body.addEventListener('input',toolbarState);
  function payload(){return {blocks:blocksOf(body),diagnostico:f('[name=diagnostico]').value,profesional:f('[name=profesional]').value,cedula:f('[name=cedula]').value,firmaVersion:(signature.active&&f('[name=cedula]').value.trim().toUpperCase().replace(/\s+/g,'')===signature.active.cedula)?signature.active.version:null,...(initial?{idPaciente:Number(initial.idPaciente),version:Number(initial.version)}:{})};}
  async function selectPatient(id){const ticket=++patientSeq;selected=null;update();if(!id)return;
   try{const p=await api('/recetas/pacientes/'+id+'/datos');if(!live()||ticket!==patientSeq||!form.isConnected)return;selected=p;note(p.edad?'':'Registra la fecha de nacimiento en el expediente para crear la receta.',!p.edad);update();}catch(e){note(e.message,true);}
  }
  const search=f('[data-rx-search]'),pop=f('[data-rx-options]'),toggle=f('[data-rx-toggle]');
  if(search){
   let results=[],active=-1;
   function close(){searchSeq++;clearTimeout(searchTimer);pop.hidden=true;search.setAttribute('aria-expanded','false');toggle.setAttribute('aria-expanded','false');search.removeAttribute('aria-activedescendant');active=-1;}
   function highlight(i){active=i;for(const [n,b] of [...pop.querySelectorAll('[role=option]')].entries())b.setAttribute('aria-selected',String(n===i));const el=pop.querySelector('[aria-selected=true]');if(el){search.setAttribute('aria-activedescendant',el.id);el.scrollIntoView({block:'nearest'});}else search.removeAttribute('aria-activedescendant');}
   function choose(i){const p=results[i];if(!p)return;search.value=p.nombreCompleto||'Paciente';close();selectPatient(p.idPaciente);}
   async function findPatients(all=false){
    const ticket=++searchSeq;pop.hidden=false;search.setAttribute('aria-expanded','true');toggle.setAttribute('aria-expanded','true');
    pop.textContent='Consultando pacientes…';active=-1;results=[];
    try{const d=await api('/pacientes?'+new URLSearchParams({buscar:all?'':search.value.trim(),pagina:'1',limite:'30'}));if(!live()||ticket!==searchSeq||!form.isConnected)return;
     results=(d.items||[]).filter(p=>Number.isSafeInteger(Number(p.idPaciente))&&Number(p.idPaciente)>0);pop.replaceChildren();
     for(const [i,p] of results.entries()){const b=document.createElement('button');b.type='button';b.id=pop.id+'-'+i;b.setAttribute('role','option');b.setAttribute('aria-selected','false');b.tabIndex=-1;const name=document.createElement('span');name.textContent=p.nombreCompleto||'Paciente';const sub=document.createElement('small');sub.textContent=p.numeroExpediente||'Sin expediente';b.append(name,sub);b.onpointerdown=e=>e.preventDefault();b.onclick=()=>choose(i);pop.append(b);}
     if(!results.length)pop.textContent='No se encontraron pacientes.';
    }catch(e){if(ticket===searchSeq)pop.textContent=e.message;}
   }
   search.onfocus=()=>{if(!busy)findPatients(Boolean(selected));};
   search.onblur=close;
   search.oninput=()=>{selected=null;patientSeq++;searchSeq++;clearTimeout(searchTimer);update();searchTimer=setTimeout(()=>findPatients(),250);};
   toggle.onpointerdown=e=>e.preventDefault();toggle.onclick=()=>{if(busy)return;if(!pop.hidden)close();else{search.focus();findPatients(true);}};
   search.onkeydown=e=>{if(e.key==='Escape'&&!pop.hidden){e.preventDefault();e.stopPropagation();close();}else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(pop.hidden)findPatients(true);else if(results.length)highlight(e.key==='ArrowDown'?Math.min(active+1,results.length-1):Math.max(0,active-1));}else if(e.key==='Enter'&&!pop.hidden){e.preventDefault();if(active>=0)choose(active);}else if(e.key==='Tab')close();};
  }else if(!initial&&fixed)selectPatient(patientId);
  const dx=f('[name=diagnostico]'),dxPop=f('[data-rx-dx-options]'),dxToggle=f('[data-rx-dx-toggle]');
  let dxItems=[],dxActive=-1;
  function closeDx(){dxPop.hidden=true;dx.setAttribute('aria-expanded','false');dxToggle.setAttribute('aria-expanded','false');dx.removeAttribute('aria-activedescendant');dxActive=-1;}
  function markDx(i){dxActive=i;for(const [n,b] of [...dxPop.children].entries())b.setAttribute('aria-selected',String(n===i));const el=dxPop.children[i];if(el){dx.setAttribute('aria-activedescendant',el.id);el.scrollIntoView({block:'nearest'});}}
  function chooseDx(i){if(!dxItems[i])return;dx.value=dxItems[i];closeDx();update();}
  function showDx(all=false){
   if(busy)return;dxItems=diagnoses.filter(d=>all||d.toLocaleLowerCase('es-MX').includes(dx.value.trim().toLocaleLowerCase('es-MX')));dxActive=-1;dxPop.replaceChildren();
   for(const [i,d] of dxItems.entries()){const b=document.createElement('button');b.type='button';b.id=dxPop.id+'-'+i;b.textContent=d;b.setAttribute('role','option');b.setAttribute('aria-selected','false');b.tabIndex=-1;b.onpointerdown=e=>e.preventDefault();b.onclick=()=>chooseDx(i);dxPop.append(b);}
   if(!dxItems.length)dxPop.textContent='Puedes escribir un diagnóstico personalizado.';
   dxPop.hidden=false;dx.setAttribute('aria-expanded','true');dxToggle.setAttribute('aria-expanded','true');dx.removeAttribute('aria-activedescendant');
  }
  dx.onfocus=()=>showDx();dx.oninput=()=>showDx();dx.onblur=closeDx;
  dxToggle.onpointerdown=e=>e.preventDefault();dxToggle.onclick=()=>{if(!dxPop.hidden)closeDx();else{dx.focus();showDx(true);}};
  dx.onkeydown=e=>{if(e.key==='Escape'&&!dxPop.hidden){e.preventDefault();e.stopPropagation();closeDx();}else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(dxPop.hidden)showDx(true);else if(dxItems.length)markDx(e.key==='ArrowDown'?Math.min(dxActive+1,dxItems.length-1):Math.max(0,dxActive-1));}else if(e.key==='Enter'&&!dxPop.hidden){e.preventDefault();if(dxActive>=0)chooseDx(dxActive);else closeDx();}};
  function applySignature(){if(!initial&&signature.active){f('[name=profesional]').value=signature.active.profesional;f('[name=cedula]').value=signature.active.cedula;}update();}
  if(initial){f('[name=diagnostico]').value=initial.diagnostico||'';f('[name=profesional]').value=initial.profesional||'';f('[name=cedula]').value=initial.cedula||'';fill(body,initial.blocks,true);}
  clear?.addEventListener('click',async()=>{if(busy)return;if(!await confirmation.ask({title:'¿Limpiar receta?',description:'Se borrarán los datos y las indicaciones del borrador actual. Las recetas guardadas no se modificarán.',action:'Limpiar receta',kind:'warning'})||busy||!live()||!form.isConnected)return;body.replaceChildren();for(const x of form.querySelectorAll('[name]'))x.value='';selection=null;if(search){search.value='';selected=null;patientSeq++;searchSeq++;clearTimeout(searchTimer);pop.hidden=true;search.setAttribute('aria-expanded','false');toggle.setAttribute('aria-expanded','false');}closeDx();note('');applySignature();});
  f('[data-rx-cancel]')?.addEventListener('click',()=>closeEdit());
  f('[data-rx-pdf]').onclick=async()=>{try{await openPdf(initial?'/recetas/'+initial.idReceta+'/preview':'/recetas/pacientes/'+selected.idPaciente+'/preview','vista-previa',payload());}catch(e){note(e.message,true);}};
  form.onsubmit=async e=>{
   e.preventDefault();update();if(busy||submit.disabled||!form.reportValidity())return;
   const data=payload(),id=selected.idPaciente;busy=true;signature.disable(true);const label=submit.textContent;submit.textContent='Guardando…';submit.dataset.saving='true';body.contentEditable='false';const controls=[...form.querySelectorAll('button,input,select'),clear].filter(x=>x&&!x.disabled);controls.forEach(x=>x.disabled=true);update();
   submit.disabled=true;let saved=null;
   try{saved=await api(initial?'/recetas/'+initial.idReceta:'/recetas/pacientes/'+id,{method:initial?'PUT':'POST',body:JSON.stringify(data)});}
   catch(e){note(e.message,true);}
   finally{busy=false;delete submit.dataset.saving;signature.disable(false);controls.forEach(x=>x.disabled=false);body.contentEditable='true';submit.textContent=label;update();}
   if(!saved||!live())return;
   if(initial){edit.close();}else{body.replaceChildren();for(const x of form.querySelectorAll('[name]'))x.value='';selection=null;applySignature();}
   page=1;await load();notify('Receta '+saved.folio+' guardada.');
   try{await downloadSaved(saved);}catch(e){notify('Receta guardada. Puedes descargar el PDF desde el historial. '+e.message,true);}
  };
  if(initial)update();else applySignature();return {isBusy:()=>busy,update,applySignature};
 }
 async function openEdit(r){
  if(editingLoading||edit.open)return;editingLoading=true;
  try{const data=await api('/recetas/'+r.idReceta);if(!live())return;
   const content=$('[data-rx-edit-content]');content.innerHTML=composer('ssl-edit',true);edit.querySelector('h2').textContent='Editar receta · '+data.folio;
   editForm=bindForm(content.querySelector('form'),data);edit.showModal();
  }finally{editingLoading=false;}
 }
 async function closeEdit(){
  if(!edit.open||editForm?.isBusy())return;const current=editForm;
  const accepted=await confirmation.ask({title:'¿Salir sin guardar?',description:'Los cambios que hayas realizado en esta receta no se guardarán. Puedes continuar editando o salir sin guardar.',action:'Salir sin guardar',cancelLabel:'Seguir editando',kind:'warning'});
  if(accepted&&live()&&edit.open&&editForm===current&&!current?.isBusy())edit.close();
 }
 edit.addEventListener('cancel',e=>{e.preventDefault();closeEdit();});$('[data-rx-close]').onclick=closeEdit;edit.addEventListener('close',()=>{editForm=null;$('[data-rx-edit-content]').replaceChildren();});
 newForm=bindForm($('.ssl-rx-composer form'));void signature.load();load();return dispose;
}
async function standalone(host,API_URL){
 const errors=window.SamanthaRequestErrors;
 const api=async(path,options={})=>{let response;try{response=await fetch(API_URL+path,{...options,credentials:'same-origin',headers:{'Content-Type':'application/json',...(options.headers||{})}});}catch(_){throw errors.networkError();}const d=await errors.parseJson(response);if(!response.ok||d.ok===false||!(response.headers.get('Content-Type')||'').includes('application/json'))throw errors.errorFrom(response,d);return d;};
 return show({host,api,API_URL});
}
window.SamanthaPrescriptions={render:show,standalone};
})();
