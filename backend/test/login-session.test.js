'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
process.env.NODE_ENV='production';
process.env.SITE_USER='ssl-test-user';process.env.SITE_PASSWORD='ssl-test-password';
const app=require('../src/app');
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
 const remembered=await sign({...valid,remember:true});assert.equal(remembered.status,200);assert.match(remembered.headers.get('set-cookie'),/Max-Age=86400/);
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
