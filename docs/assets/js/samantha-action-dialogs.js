/* Samantha's Studio Lab · Diálogos de acción compartidos. */
(()=>{
 'use strict';
 if(window.SSLDialogs)return;
 let ui,pending=null,scheduled=false,leaving=false;
 const notices=[];
 function mount(){
  if(ui)return ui;
  const d=document.createElement('dialog');d.className='ssl-action-dialog';
  d.setAttribute('aria-labelledby','ssl-action-title');d.setAttribute('aria-describedby','ssl-action-description');
  d.innerHTML='<div class="ssl-action-inner"><button type="button" class="ssl-action-x" aria-label="Cerrar">×</button><span class="ssl-action-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path class="ssl-action-symbol" d="M12 8v4m0 4h.01"/></svg></span><h2 id="ssl-action-title"></h2><p id="ssl-action-description"></p><form class="ssl-action-form"><label class="ssl-action-field" hidden><span></span><textarea rows="3" maxlength="500"></textarea></label><div class="ssl-action-buttons"><button type="button" class="ssl-action-cancel">Cancelar</button><button type="submit" class="ssl-action-accept"></button></div></form></div>';
  document.body.append(d);const $=s=>d.querySelector(s);
  ui={d,title:$('#ssl-action-title'),description:$('#ssl-action-description'),symbol:$('.ssl-action-symbol'),field:$('.ssl-action-field'),label:$('.ssl-action-field span'),input:$('.ssl-action-field textarea'),cancel:$('.ssl-action-cancel'),accept:$('.ssl-action-accept'),form:$('.ssl-action-form')};
  ui.form.addEventListener('submit',e=>{
   e.preventDefault();if(!pending)return;
   if(pending.mode==='input'&&pending.opts.required&&!ui.input.value.trim()){ui.input.focus();return;}
   finish(pending.mode==='input'?ui.input.value:true);
  });
  ui.cancel.addEventListener('click',cancel);$('.ssl-action-x').addEventListener('click',cancel);
  d.addEventListener('cancel',e=>{e.preventDefault();cancel();});
  d.addEventListener('close',()=>{if(pending&&!d.open)cancel();});
  return ui;
 }
 function fallback(mode){return mode==='input'?null:false;}
 function finish(value){
  if(!pending)return;
  const p=pending;pending=null;
  if(ui.d.open)ui.d.close();
  ui.input.value='';ui.description.textContent='';ui.title.textContent='';
  if(p.opener?.isConnected&&!p.opener.disabled)try{p.opener.focus({preventScroll:true});}catch{}
  p.resolve(value);schedule();
 }
 function cancel(){if(pending)finish(fallback(pending.mode));}
 function schedule(){
  if(scheduled||pending||leaving||!notices.length)return;
  scheduled=true;
  setTimeout(()=>{
   scheduled=false;
   if(pending||leaving||!notices.length)return;
   const next=notices.shift();show('notice',next.opts).then(next.resolve);
  },0);
 }
 function show(mode,opts={}){
  if(pending||leaving||!document.body)return Promise.resolve(fallback(mode));
  const u=mount(),kind=['info','warning','danger','success'].includes(opts.kind)?opts.kind:'info';
  u.d.dataset.kind=kind;u.title.textContent=opts.title||'Confirmar acción';u.description.textContent=opts.description||'';
  u.symbol.setAttribute('d',kind==='success'?'m8 12 3 3 5-6':kind==='info'?'M12 11v5m0-8h.01':'M12 8v4m0 4h.01');
  u.field.hidden=mode!=='input';u.input.disabled=mode!=='input';u.input.required=mode==='input'&&!!opts.required;u.input.value=mode==='input'?String(opts.initial??''):'';
  u.label.textContent=opts.label||'Motivo';u.cancel.hidden=mode==='notice';u.cancel.textContent=opts.cancelLabel||'Cancelar';u.accept.textContent=opts.action||(mode==='notice'?'Entendido':'Continuar');
  return new Promise(resolve=>{
   pending={mode,opts,resolve,opener:document.activeElement};
   try{u.d.showModal();(mode==='input'?u.input:mode==='notice'?u.accept:u.cancel).focus({preventScroll:true});}catch{cancel();}
  });
 }
 window.addEventListener('keydown',e=>{if(pending&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();cancel();}},true);
 window.addEventListener('pagehide',()=>{leaving=true;cancel();while(notices.length)notices.shift().resolve(false);});
 window.addEventListener('pageshow',()=>{leaving=false;schedule();});
 window.SSLDialogs=Object.freeze({
  ask:opts=>show('ask',opts),
  input:opts=>show('input',opts),
  notice:opts=>leaving?Promise.resolve(false):pending||notices.length?new Promise(resolve=>{notices.push({opts,resolve});schedule();}):show('notice',opts),
  isOpen:()=>Boolean(pending)
 });
})();
