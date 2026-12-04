'use strict';
const form=document.getElementById('loginForm'),password=document.getElementById('password'),toggle=document.getElementById('togglePassword'),submit=document.getElementById('submitBtn'),status=document.getElementById('status');
toggle.addEventListener('click',()=>{const showing=password.type==='text';password.type=showing?'password':'text';toggle.setAttribute('aria-label',showing?'Mostrar contraseña':'Ocultar contraseña');});
form.addEventListener('submit',async event=>{
 event.preventDefault();if(submit.disabled)return;
 if(location.hostname.endsWith('.github.io')){status.textContent='Abre el portal seguro del consultorio para iniciar sesión.';return;}
 submit.disabled=true;submit.classList.add('loading');submit.textContent='Validando acceso…';status.className='status';status.textContent='';
 try{
 const response=await fetch('/api/auth/login',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:document.getElementById('email').value.trim(),password:password.value,remember:document.getElementById('remember').checked})});
 const result=await response.json().catch(()=>({}));
 if(!response.ok||!result.ok)throw Error(result.mensaje||'No se pudo validar el acceso. Revisa la conexión.');
 password.value='';location.replace('/index.html');
 }catch(error){status.className='status error';status.textContent=error.message;submit.disabled=false;submit.classList.remove('loading');submit.textContent='Entrar a mi consultorio →';}
});
