/* Cierre de sesión para todas las páginas clínicas; nunca guarda credenciales. */
(function(){
 'use strict';
 if(location.hostname.endsWith('.github.io'))return;
 const button=document.createElement('button');
 button.type='button';button.className='ssl-session-logout';button.textContent='Cerrar sesión';button.setAttribute('aria-label','Cerrar sesión del consultorio');
 const place=()=>{
  const target=document.querySelector('.dc-header-tools')||document.querySelector('.ssl-standalone-sidebar')||document.querySelector('.ph-topbar')||document.querySelector('.top-actions')||document.body;
  if(button.parentNode!==target)target.append(button);
  button.classList.toggle('ssl-session-fallback',target===document.body);
 };
 const start=()=>{
  place();const observer=new MutationObserver(place);observer.observe(document.body,{childList:true,subtree:true});
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
 button.addEventListener('click',async()=>{
  if(button.disabled)return;button.disabled=true;
  try{const res=await fetch('/api/auth/logout',{method:'POST',credentials:'same-origin',cache:'no-store'});
   if(!res.ok&&res.status!==401)throw Error('No se pudo cerrar sesión.');
   location.replace('/login.html');
  }catch(e){button.disabled=false;alert(e.message);}
 });
 window.addEventListener('pageshow',async event=>{
  if(!event.persisted)return;
  try{const res=await fetch('/api/auth/me',{credentials:'same-origin',cache:'no-store'});if(res.status===401)location.replace('/login.html');}catch(_){}
 });
})();
