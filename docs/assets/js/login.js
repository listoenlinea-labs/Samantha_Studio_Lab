'use strict';
const form=document.getElementById('loginForm'),password=document.getElementById('password'),username=document.getElementById('email'),remember=document.getElementById('remember'),toggle=document.getElementById('togglePassword'),submit=document.getElementById('submitBtn'),status=document.getElementById('status');
const query=new URLSearchParams(location.search);
if(query.get('error')==='login'){status.className='status error';status.textContent='No se pudo iniciar sesión. Verifica tus datos o intenta nuevamente.';history.replaceState(null,'',location.pathname);}
function hints(){form.autocomplete=remember.checked?'on':'off';password.autocomplete=remember.checked?'current-password':'off';}
remember.addEventListener('change',hints);hints();
toggle.addEventListener('click',()=>{const showing=password.type==='text';password.type=showing?'password':'text';toggle.setAttribute('aria-label',showing?'Mostrar contraseña':'Ocultar contraseña');});
form.addEventListener('submit',async event=>{
 if(location.hostname.endsWith('.github.io')){event.preventDefault();status.textContent='Abre el portal seguro del consultorio.';return;}
 if(submit.disabled){event.preventDefault();return;}
 if(remember.checked){
  // Native form submission + redirect allows the browser/password manager to offer saving.
  // Never store the password ourselves. The browser decides whether to offer or save it.
  password.type='password';hints();return;
 }
 event.preventDefault();submit.disabled=true;submit.textContent='Validando acceso…';status.className='status';status.textContent='';
 try{const response=await fetch('/api/auth/login',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:username.value.trim(),password:password.value,remember:false})});const result=await response.json().catch(()=>({}));if(!response.ok||!result.ok)throw Error(result.mensaje||'No se pudo validar el acceso.');password.value='';location.replace('/index.html');}
 catch(error){status.className='status error';status.textContent=error.message;submit.disabled=false;submit.textContent='Entrar a mi consultorio →';}
});
window.addEventListener('pageshow',()=>{submit.disabled=false;hints();});
