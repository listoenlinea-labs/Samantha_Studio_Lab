'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
process.env.NODE_ENV='production';
process.env.SITE_USER='ssl-test-user';process.env.SITE_PASSWORD='ssl-test-password';
const os=require('node:os');
const sessionDir=fs.mkdtempSync(path.join(os.tmpdir(),'samantha-login-test-'));
process.env.SSL_SESSION_FILE=path.join(sessionDir,'sessions.json');
process.env.SSL_PUBLIC_ORIGIN='https://consultorio-dentista.listoenlinea.host';
const app=require('../src/app');
test.after(()=>fs.rmSync(sessionDir,{recursive:true,force:true}));
test('login público, sesión segura y protección de todos los recursos clínicos',async t=>{
 const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const base='http://127.0.0.1:'+server.address().port;
 const request=(url,init={})=>fetch(base+url,{redirect:'manual',...init});
 const sign=(data,headers={})=>request('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(data)});
 const valid={username:'ssl-test-user',password:'ssl-test-password'};
 const landing=await request('/');assert.equal(landing.status,303);assert.equal(landing.headers.get('location'),'/login.html');
 for(const url of ['/login.html','/assets/css/samantha-login.css','/assets/js/login.js','/assets/img/logo-ssl.svg']){
  const r=await request(url);assert.equal(r.status,200,url);assert.equal(r.headers.get('www-authenticate'),null);await r.arrayBuffer();
 }
 for(const url of ['/index.html','/pacientes.html','/historial-paciente.html','/recetas.html']){
  const r=await request(url);assert.equal(r.status,303,url);assert.equal(r.headers.get('location'),'/login.html');
 }
 for(const url of ['/api/pacientes','/api/pacientes/1/foto','/api/recetas','/api/health','/assets/js/clinic-seed.js']){
  const r=await request(url);assert.equal(r.status,401,url);assert.equal(r.headers.get('www-authenticate'),null);
 }
 const basic=await request('/api/pacientes',{headers:{Authorization:'Basic '+Buffer.from('ssl-test-user:ssl-test-password').toString('base64')}});assert.equal(basic.status,401);
 assert.equal((await sign({...valid,password:'incorrecta'})).status,401);
 assert.equal((await sign(valid,{'Sec-Fetch-Site':'cross-site'})).status,403);
 const signed=await sign(valid);assert.equal(signed.status,200);
 const raw=signed.headers.get('set-cookie');assert.match(raw,/__Host-ssl_session=[a-f0-9]{64}/);assert.match(raw,/HttpOnly/i);assert.match(raw,/Secure/i);assert.match(raw,/SameSite=Strict/i);assert.match(raw,/Path=\//i);assert.doesNotMatch(raw,/Max-Age/i);
 const cookie=raw.split(';')[0],headers={Cookie:cookie};
 const me=await request('/api/auth/me',{headers});assert.equal(me.status,200);
 const page=await request('/index.html',{headers});assert.equal(page.status,200);assert.match(page.headers.get('cache-control'),/no-store/);
 const altered=await request('/api/auth/me',{headers:{Cookie:cookie+'0'}});assert.equal(altered.status,401);
 const cross=await request('/api/auth/logout',{method:'POST',headers:{...headers,'Sec-Fetch-Site':'cross-site'}});assert.equal(cross.status,403);
 const out=await request('/api/auth/logout',{method:'POST',headers});assert.equal(out.status,200);assert.match(out.headers.get('set-cookie'),/Expires=/i);
 assert.equal((await request('/api/auth/me',{headers})).status,401);
 const remembered=await sign({...valid,remember:true});assert.equal(remembered.status,200);assert.match(remembered.headers.get('set-cookie'),/Max-Age=2592000/);
});
test('login con SVG manuscrito, arte dental y formulario real sin scripts inline',()=>{
 const read=p=>fs.readFileSync(path.join(__dirname,'../../docs',p),'utf8');
 const h=read('login.html'),css=read('assets/css/samantha-login.css'),js=read('assets/js/login.js');
 assert.equal((h.match(/class="logo-lockup"/g)||[]).length,1);
 assert.equal((h.match(/<path pathLength="100"/g)||[]).length,7);
 assert.match(h,/<title>welcome<\/title>/);assert.match(h,/ssl-dental-art/);assert.match(h,/method="post" action="\/api\/auth\/login"/);
 assert.doesNotMatch(h,/<script>|onclick=|Demo visual/);
 assert.match(css,/@keyframes ssl-write/);assert.match(css,/prefers-reduced-motion:reduce/);assert.match(css,/animation:float/);assert.match(css,/animation:twinkle/);
 assert.match(js,/fetch\('\/api\/auth\/login'/);assert.match(js,/if\(!response.ok\|\|!result.ok\)/);
});

test('Hostinger proxy: origen HTTPS público, formulario nativo y referencia de errores',async t=>{
 const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const base='http://127.0.0.1:'+server.address().port;
 const origin='https://consultorio-dentista.listoenlinea.host';
 const data={username:'ssl-test-user',password:'ssl-test-password',remember:true};
 const sign=(payload,site=origin,native=false)=>fetch(base+'/api/auth/login',{
  method:'POST',redirect:'manual',headers:{Origin:site,'Sec-Fetch-Site':'same-origin','Content-Type':native?'application/x-www-form-urlencoded':'application/json'},
  body:native?new URLSearchParams(payload):JSON.stringify(payload)
 });
 const normal=await sign({...data,remember:false});
 assert.equal(normal.status,200);assert.match(normal.headers.get('x-request-id'),/^[A-F0-9]{12}$/);
 assert.match(normal.headers.get('set-cookie'),/HttpOnly/i);
 const native=await sign(data,origin,true);
 assert.equal(native.status,303);assert.equal(native.headers.get('location'),'/index.html');
 assert.match(native.headers.get('set-cookie'),/Max-Age=2592000/);
 const wrong=await sign({...data,password:'wrong'},origin,true);
 assert.equal(wrong.status,303);assert.match(wrong.headers.get('location'),/^\/login\.html\?error=login&ref=[A-F0-9]{12}$/);
 const denied=await sign(data,'https://untrusted.example');
 assert.equal(denied.status,403);const error=await denied.json();
 assert.equal(error.codigo,'ORIGIN_DENIED');assert.equal(error.requestId,denied.headers.get('x-request-id'));
 const deniedForm=await sign(data,'https://untrusted.example',true);
 assert.equal(deniedForm.status,303);assert.match(deniedForm.headers.get('location'),/error=origin&ref=/);
 assert.equal(deniedForm.headers.get('set-cookie'),null);
 // Simular un almacén no escribible sin depender de permisos del usuario de CI.
 fs.rmSync(process.env.SSL_SESSION_FILE,{force:true});fs.mkdirSync(process.env.SSL_SESSION_FILE);
 t.after(()=>fs.rmSync(process.env.SSL_SESSION_FILE,{recursive:true,force:true}));
 const unavailable=await sign(data,origin,true);
 assert.equal(unavailable.status,303);assert.match(unavailable.headers.get('location'),/error=session&ref=/);
 assert.equal(unavailable.headers.get('set-cookie'),null);
 const fallback=await sign({...data,remember:false});
 assert.equal(fallback.status,200);assert.doesNotMatch(fallback.headers.get('set-cookie'),/Max-Age/i);
});

test('iOS: Origin null legítimo, JSON de mismo origen y rechazo de sitios ajenos',async t=>{
 const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
 const base='http://127.0.0.1:'+server.address().port;
 const payload={username:'ssl-test-user',password:'ssl-test-password',remember:false};
 const sign=(headers,body=payload)=>fetch(base+'/api/auth/login',{method:'POST',redirect:'manual',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
 const opaque=await sign({Origin:'null','Sec-Fetch-Site':'same-origin'});
 assert.equal(opaque.status,200);assert.equal(opaque.headers.get('access-control-allow-origin'),null);
 const legacy=await sign({Origin:'null','X-SSL-Request':'1'});
 assert.equal(legacy.status,200);assert.equal(legacy.headers.get('access-control-allow-origin'),null);
 const denied=await sign({Origin:'null','Sec-Fetch-Site':'cross-site','X-SSL-Request':'1'});
 assert.equal(denied.status,403);
 const opaqueNative=await fetch(base+'/api/auth/login',{method:'POST',redirect:'manual',headers:{Origin:'null','Sec-Fetch-Site':'same-origin','Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({username:payload.username,password:payload.password})});
 assert.equal(opaqueNative.status,303);assert.equal(opaqueNative.headers.get('location'),'/index.html');
 const foreign=await sign({Origin:'https://untrusted.example','X-SSL-Request':'1'});
 assert.equal(foreign.status,403);assert.equal(foreign.headers.get('set-cookie'),null);
 const unproven=await sign({Origin:'null'});assert.equal(unproven.status,403);
 const preflight=await fetch(base+'/api/auth/login',{method:'OPTIONS',headers:{Origin:'null','Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type,x-ssl-request'}});
 assert.equal(preflight.headers.get('access-control-allow-origin'),null);
 const unauthorized=await fetch(base+'/api/profile/photo');assert.equal(unauthorized.status,401);
 const rejected=await fetch(base+'/api/profile/photo',{method:'PUT',headers:{Cookie:opaque.headers.get('set-cookie').split(';')[0],'Content-Type':'application/json'},body:JSON.stringify({photo_data:'invalid'})});
 assert.equal(rejected.status,400);
});
