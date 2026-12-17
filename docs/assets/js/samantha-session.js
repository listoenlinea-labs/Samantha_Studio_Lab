/* Cierre de sesión real, en el perfil del menú móvil y escritorio. */
(function(){
 'use strict';
 if(location.hostname.endsWith('.github.io'))return;
 const icon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5m5-15 7 7-7 7m7-7H9"/></svg>';
 let pending=false;
 const buttons=[];
 function make(kind){
  const b=document.createElement('button');b.type='button';b.className='ssl-session-logout '+kind;
  b.innerHTML=icon+'<span>Cerrar sesión</span>';b.setAttribute('aria-label','Cerrar sesión');b.title='Cerrar sesión';b.addEventListener('click',logout);buttons.push(b);return b;
 }
 const desktop=make('ssl-logout-primary'),mobile=make('ssl-logout-mobile');
 function place(){
  const drawer=document.querySelector('.ssl-mobile-drawer-account');
  const target=document.querySelector('.ssl-desktop-account')||document.querySelector('.dc-header-tools')||document.querySelector('.ssl-standalone-sidebar')||document.querySelector('.ph-topbar')||document.querySelector('.top-actions')||document.body;
  if(desktop.parentNode!==target)target.append(desktop);
  desktop.classList.toggle('ssl-session-fallback',target===document.body);
  desktop.classList.toggle('ssl-has-drawer',Boolean(drawer));
  if(drawer&&mobile.parentNode!==drawer)drawer.append(mobile);
  if(!drawer&&mobile.isConnected)mobile.remove();
 }
 async function logout(){
  if(pending)return;pending=true;buttons.forEach(b=>b.disabled=true);
  try{
   const res=await fetch('/api/auth/logout',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-SSL-Request':'1'}});
   if(!res.ok&&res.status!==401)throw Error('No se pudo cerrar sesión. Intenta nuevamente.');
   try{localStorage.removeItem('ssl-active-role')}catch(_){}
   location.replace('/login.html');
  }catch(e){try{await window.SSLDialogs.notice({title:'No se pudo cerrar sesión',description:e.message,kind:'warning'});}finally{pending=false;buttons.forEach(b=>b.disabled=false);}}
 }
 let photoUrl=null,profileBusy=false,profileDialog=null,activeTrigger=null,staged=null,removePhoto=false,previewUrl=null;
 const profileButtons=new Map();
 function paint(el,url){
  if(el.dataset.photo===String(url||''))return;
  el.dataset.photo=String(url||'');el.replaceChildren();
  if(url){const img=document.createElement('img');img.src=url;img.alt='';el.append(img)}else el.textContent='SS';
 }
 function avatar(target,kind,replace){
  if(!target)return;
  let button=profileButtons.get(kind);
  if(!button){
   button=document.createElement('button');button.type='button';button.className='ssl-profile-avatar ssl-profile-'+kind;button.title='Editar foto de perfil';button.setAttribute('aria-label','Editar foto de perfil');button.setAttribute('aria-haspopup','dialog');
   button.addEventListener('click',()=>openProfile(button));profileButtons.set(kind,button);
  }
  paint(button,photoUrl);
  if(replace&&replace!==button)replace.replaceWith(button);else if(button.parentNode!==target)target.append(button);
 }
 function placeProfile(){
  const desktop=document.querySelector('.ssl-desktop-account,.dc-profile'),drawer=document.querySelector('.ssl-mobile-drawer-account'),top=document.querySelector('.app-topbar .top-actions');
  if(desktop)avatar(desktop,'desktop',desktop.querySelector('.dc-avatar'));
  if(drawer)avatar(drawer,'drawer',drawer.querySelector(':scope > span'));
  if(top)avatar(top,'mobile');
  if(!desktop&&!top)avatar(document.querySelector('.ph-top-actions')||document.querySelector('.ph-topbar')||document.querySelector('.top-actions')||document.body,'standalone');
 }
 async function profileRequest(method,data){
  const response=await fetch('/api/profile/photo',{method,credentials:'same-origin',cache:'no-store',headers:{...(method!=='GET'?{'Content-Type':'application/json','X-SSL-Request':'1'}:{})},...(data?{body:JSON.stringify({photo_data:data})}:{})});
  if(response.status===401)throw Error('No se pudo verificar el acceso al perfil.');
  if(method==='GET'&&response.status===404)return null;
  if(!response.ok){const result=await response.json().catch(()=>({}));throw Error(result.mensaje||'No se pudo actualizar la foto de perfil.');}
  return method==='GET'?response.blob():null;
 }
 function applyPhoto(blob){const old=photoUrl;photoUrl=blob?URL.createObjectURL(blob):null;for(const b of profileButtons.values())paint(b,photoUrl);if(old)URL.revokeObjectURL(old);}
 function releasePreview(){if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;}
 const field=id=>profileDialog.querySelector('#'+id);
 function message(text,error=false){const el=field('ssl-profile-message');el.textContent=text;el.classList.toggle('is-error',error);}
 function drawProfile(){paint(field('ssl-profile-preview'),removePhoto?null:previewUrl||photoUrl);field('ssl-profile-remove').hidden=!photoUrl&&!staged;for(const id of ['ssl-profile-file','ssl-profile-select','ssl-profile-close','ssl-profile-cancel','ssl-profile-remove'])field(id).disabled=profileBusy;field('ssl-profile-save').disabled=profileBusy||(!staged&&!removePhoto);profileDialog.setAttribute('aria-busy',String(profileBusy));}
 async function preparePhoto(file){
  if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size<20||file.size>20*1024*1024)throw Error('Elige una imagen JPG, PNG o WEBP de hasta 20 MB.');
  const url=URL.createObjectURL(file);
  try{const img=new Image();img.src=url;await img.decode();const side=Math.min(img.naturalWidth,img.naturalHeight);if(!side)throw Error('La imagen no se pudo leer.');
   const canvas=document.createElement('canvas');canvas.width=canvas.height=512;const ctx=canvas.getContext('2d');if(!ctx)throw Error('No se pudo preparar la imagen.');
   ctx.fillStyle='#fff';ctx.fillRect(0,0,512,512);ctx.drawImage(img,(img.naturalWidth-side)/2,(img.naturalHeight-side)/2,side,side,0,0,512,512);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.86));if(!blob||blob.size>512*1024)throw Error('No se pudo reducir la imagen.');
   const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('No se pudo leer la imagen.'));reader.readAsDataURL(blob);});return {blob,data};
  }finally{URL.revokeObjectURL(url);}
 }
 function createProfileDialog(){
  profileDialog=document.createElement('dialog');profileDialog.className='ssl-profile-dialog';profileDialog.setAttribute('aria-labelledby','ssl-profile-title');
  profileDialog.innerHTML='<div class="ssl-profile-head"><div><small>MI CUENTA</small><h2 id="ssl-profile-title">Foto de perfil</h2></div><button type="button" id="ssl-profile-close" aria-label="Cerrar">×</button></div><div class="ssl-profile-identity"><div id="ssl-profile-preview" class="ssl-profile-preview" aria-hidden="true">SS</div><h3>Samantha Studio</h3><p>Tu imagen en el consultorio</p></div><input type="file" id="ssl-profile-file" accept="image/jpeg,image/png,image/webp" hidden><div class="ssl-profile-options"><button type="button" id="ssl-profile-select">Elegir fotografía</button><button type="button" id="ssl-profile-remove">Quitar foto</button></div><p class="ssl-profile-hint">JPG, PNG o WEBP · Ajuste automático a formato circular.</p><p id="ssl-profile-message" role="status" aria-live="polite"></p><div class="ssl-profile-actions"><button type="button" id="ssl-profile-cancel">Cancelar</button><button type="button" id="ssl-profile-save" disabled>Guardar cambios</button></div>';
  document.body.append(profileDialog);
  const close=()=>{if(!profileBusy)profileDialog.close()};
  field('ssl-profile-close').addEventListener('click',close);field('ssl-profile-cancel').addEventListener('click',close);
  profileDialog.addEventListener('cancel',e=>{if(profileBusy)e.preventDefault()});
  profileDialog.addEventListener('close',()=>{releasePreview();staged=null;removePhoto=false;activeTrigger?.focus()});
  field('ssl-profile-select').addEventListener('click',()=>field('ssl-profile-file').click());
  field('ssl-profile-file').addEventListener('change',async e=>{
   const file=e.target.files?.[0];if(!file||profileBusy)return;profileBusy=true;drawProfile();message('Preparando fotografía…');
   try{const result=await preparePhoto(file);releasePreview();staged=result;previewUrl=URL.createObjectURL(result.blob);removePhoto=false;message('Vista previa lista. Guarda los cambios para aplicar la foto.');}
   catch(err){message(err.message,true)}finally{e.target.value='';profileBusy=false;drawProfile()}
  });
  field('ssl-profile-remove').addEventListener('click',()=>{releasePreview();staged=null;removePhoto=Boolean(photoUrl);message(removePhoto?'La foto se quitará al guardar.':'Selección descartada.');drawProfile()});
  field('ssl-profile-save').addEventListener('click',async()=>{
   if(profileBusy||(!staged&&!removePhoto))return;profileBusy=true;drawProfile();message('Guardando cambios…');
   try{if(removePhoto){await profileRequest('DELETE');applyPhoto(null)}else{await profileRequest('PUT',staged.data);applyPhoto(staged.blob)}profileBusy=false;profileDialog.close()}
   catch(err){message(err.message,true);profileBusy=false;drawProfile()}
  });
 }
 let loaded=false,loading=null;
 async function loadProfile(){if(loaded)return;if(!loading)loading=profileRequest('GET').then(blob=>{applyPhoto(blob);loaded=true;}).finally(()=>{loading=null});return loading}
 async function openProfile(trigger){
  if(profileBusy)return;if(!profileDialog)createProfileDialog();if(profileDialog.open)return;
  activeTrigger=trigger;releasePreview();staged=null;removePhoto=false;message('');drawProfile();profileDialog.showModal();field('ssl-profile-select').focus();
  if(!loaded){profileBusy=true;drawProfile();message('Cargando fotografía…');try{await loadProfile();message('')}catch(err){message(err.message,true)}finally{profileBusy=false;drawProfile()}}
 }
 function start(){place();placeProfile();new MutationObserver(()=>{place();placeProfile()}).observe(document.body,{childList:true,subtree:true});loadProfile().catch(()=>{});}
 // Respeta cancel, incluidas protecciones durante guardado y confirmaciones.
 let pressedOutside=null;
 function outsideDialog(event) {
  const dialog=event.target;
  if(!(dialog instanceof HTMLDialogElement)||!dialog.open)return null;
  const rect=dialog.getBoundingClientRect();
  return event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom?dialog:null;
 }
 document.addEventListener('pointerdown',event=>{pressedOutside=outsideDialog(event);});
 document.addEventListener('click',event=>{
  const dialog=outsideDialog(event);
  if(dialog&&dialog===pressedOutside&&dialog.dispatchEvent(new Event('cancel',{cancelable:true})))dialog.close();
  pressedOutside=null;
 });
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
 window.addEventListener('pageshow',async event=>{if(!event.persisted)return;try{const res=await fetch('/api/auth/me',{credentials:'same-origin',cache:'no-store'});if(res.status===401)location.replace('/login.html')}catch(_){}});
})();
