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
  const target=document.querySelector('.dc-header-tools')||document.querySelector('.ssl-standalone-sidebar')||document.querySelector('.ph-topbar')||document.querySelector('.top-actions')||document.body;
  if(desktop.parentNode!==target)target.append(desktop);
  desktop.classList.toggle('ssl-session-fallback',target===document.body);
  desktop.classList.toggle('ssl-has-drawer',Boolean(drawer));
  if(drawer&&mobile.parentNode!==drawer)drawer.append(mobile);
  if(!drawer&&mobile.isConnected)mobile.remove();
 }
 async function logout(){
  if(pending)return;pending=true;buttons.forEach(b=>b.disabled=true);
  try{
   const res=await fetch('/api/auth/logout',{method:'POST',credentials:'same-origin',cache:'no-store'});
   if(!res.ok&&res.status!==401)throw Error('No se pudo cerrar sesión. Intenta nuevamente.');
   try{localStorage.removeItem('ssl-active-role')}catch(_){}
   location.replace('/login.html');
  }catch(e){pending=false;buttons.forEach(b=>b.disabled=false);alert(e.message);}
 }
 function start(){place();new MutationObserver(place).observe(document.body,{childList:true,subtree:true});}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
 window.addEventListener('pageshow',async event=>{if(!event.persisted)return;try{const res=await fetch('/api/auth/me',{credentials:'same-origin',cache:'no-store'});if(res.status===401)location.replace('/login.html')}catch(_){}});
})();
