'use strict';
const crypto=require('node:crypto');
const COOKIE='__Host-ssl_session';
const production=process.env.NODE_ENV==='production';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const store=process.env.SSL_SESSION_FILE||path.join(os.homedir(),'.samantha-private','sessions.json');
const sessions=new Map();
const REMEMBER=30*24*3600000;
function restore(){
 if(!production)return;
 try{const data=JSON.parse(fs.readFileSync(store,'utf8'));for(const [k,s] of Object.entries(data))if(/^[a-f0-9]{64}$/.test(k)&&s.remember===true&&s.expires>Date.now())sessions.set(k,s);}
 catch(e){if(e.code!=='ENOENT')throw e;}
}
function persist(){
 if(!production)return;
 fs.mkdirSync(path.dirname(store),{recursive:true,mode:0o700});
 const tmp=store+'.'+process.pid+'.tmp';
 fs.writeFileSync(tmp,JSON.stringify(Object.fromEntries([...sessions].filter(([,s])=>s.remember&&s.expires>Date.now()))),{mode:0o600});
 fs.renameSync(tmp,store);
}
restore();
const HOUR=3600000, MAX_SESSIONS=1000;
const username=process.env.SITE_USER,password=process.env.SITE_PASSWORD;
const digest=value=>crypto.createHash('sha256').update(value).digest();
const equal=(a,b)=>crypto.timingSafeEqual(digest(a),digest(b));
const publicFiles=new Set(['/login.html','/assets/css/style.css','/assets/css/doctocliq-inspired.css','/assets/css/consultorio-refresh.css','/assets/css/samantha-pastel.css','/assets/css/samantha-login.css','/assets/js/login.js','/assets/js/api-config.js','/assets/img/logo-ssl.svg']);
function assertConfigured(){if(production&&(!username||!password))throw Error('Configura SITE_USER y SITE_PASSWORD para publicar datos clínicos.');}
function token(req){const raw=req.get('cookie')||'';const values=raw.split(';').map(x=>x.trim()).filter(x=>x.startsWith(COOKIE+'=')).map(x=>x.slice(COOKIE.length+1));return values.length===1&&/^[a-f0-9]{64}$/.test(values[0])?values[0]:null;}
function key(t){return digest(t).toString('hex');}
function session(req,res){const t=token(req);if(!t)return null;const k=key(t),s=sessions.get(k);if(!s)return null;if(s.expires<=Date.now()){sessions.delete(k);return null;}if(s.remember&&res&&s.expires-Date.now()<REMEMBER-3600000){s.expires=Date.now()+REMEMBER;persist();res.cookie(COOKIE,t,{...options,maxAge:REMEMBER});}return s;}
// Hostinger puede entregar un Host interno distinto al dominio HTTPS público.
// Solo se admite este origen explícito; no se confía en X-Forwarded-Host arbitrario.
const canonicalOrigin='https://consultorio-dentista.listoenlinea.host';
const publicOrigin=String(process.env.SSL_PUBLIC_ORIGIN||canonicalOrigin).trim().replace(/\/$/,'');
function originAllowed(req,origin){
 try{const u=new URL(origin);if(u.origin!==origin||!['http:','https:'].includes(u.protocol))return false;
  if(production&&u.protocol!=='https:')return false;
  return u.host===req.get('host')||(u.origin===canonicalOrigin||u.origin===publicOrigin);
 }catch{return false;}
}
function nativeLogin(req){return req.method==='POST'&&(req.originalUrl||req.url||'').split('?')[0]==='/api/auth/login'&&Boolean(req.is('application/x-www-form-urlencoded'));}
function loginRedirect(req,res,reason='login'){
 const ref=req.requestId||res.getHeader('X-Request-ID');
 return res.redirect(303,'/login.html?error='+encodeURIComponent(reason)+(ref?'&ref='+encodeURIComponent(ref):''));
}
function sameOrigin(req){
 const site=req.get('sec-fetch-site'),origin=req.get('origin');
 // Referrer-Policy no-referrer can produce Origin: null on native POSTs.
 // A browser-controlled same-origin Fetch Metadata value is reliable; a custom
 // JSON header is also safe for opaque origins because CORS never grants them access.
 if(origin&&origin!=='null')return originAllowed(req,origin)&&site!=='cross-site';
 if(site==='cross-site'||site==='same-site')return false;
 if(origin==='null')return site==='same-origin'||(Boolean(req.is('application/json'))&&req.get('x-ssl-request')==='1');
 return !site||site==='same-origin'||site==='none';
}
function guard(req,res,next){
 if(!production)return next();
 res.set('Cache-Control','private, no-store');
 const safe=['GET','HEAD','OPTIONS'].includes(req.method);
 if(!safe&&!sameOrigin(req)){
  console.warn('[AUTH_ORIGIN_DENIED]',JSON.stringify({requestId:req.requestId||null,origin:req.get('origin')==='null'?'opaque':req.get('origin')?'other':'absent',fetchSite:['same-origin','same-site','cross-site','none'].includes(req.get('sec-fetch-site'))?req.get('sec-fetch-site'):'absent'}));
  return nativeLogin(req)?loginRedirect(req,res,'origin'):res.status(403).json({ok:false,mensaje:'No se pudo verificar el origen de esta solicitud. Recarga el login desde el portal oficial.',codigo:'ORIGIN_DENIED',requestId:req.requestId||null});
 }
 if((['GET','HEAD'].includes(req.method)&&publicFiles.has(req.path))||(req.method==='POST'&&req.path==='/api/auth/login'))return next();
 if(session(req,res))return next();
 if(['GET','HEAD'].includes(req.method)&&(req.path==='/'||(!req.path.startsWith('/api')&&req.path.endsWith('.html'))))return res.redirect(303,'/login.html');
 return res.status(401).json({ok:false,mensaje:'Inicia sesión para continuar.',codigo:'AUTH_REQUIRED'});
}
const options={httpOnly:true,secure:true,sameSite:'strict',path:'/'};
function logout(req,res){const t=token(req);if(t){sessions.delete(key(t));persist();}res.clearCookie(COOKIE,options);}
function login(req,res){
 res.set('Cache-Control','private, no-store');
 if(!sameOrigin(req))return res.status(403).json({ok:false,mensaje:'Origen no permitido.'});
 const native=Boolean(req.is('application/x-www-form-urlencoded'));
 if(!native&&!req.is('application/json'))return res.status(415).json({ok:false,mensaje:'Formato no permitido.'});
 const {username:user,password:pass}=req.body||{};
 const remember=native?req.body?.remember==='true':(req.body?.remember??false);
 const fail=(code,mensaje,reason='login')=>native?loginRedirect(req,res,reason):res.status(code).json({ok:false,mensaje,requestId:req.requestId||null});
 if(typeof user!=='string'||typeof pass!=='string'||user.length>254||pass.length>1024||typeof remember!=='boolean')return fail(400,'Revisa tus datos de acceso.');
 if(!username||!password)return fail(503,'El acceso todavía no está configurado.');
 const userOk=equal(user,username),passOk=equal(pass,password);
 if(!userOk||!passOk)return fail(401,'Usuario o contraseña incorrectos.');
 const now=Date.now();for(const [k,s] of sessions)if(s.expires<=now)sessions.delete(k);
 const old=token(req),oldKey=old&&key(old),oldSession=oldKey&&sessions.get(oldKey);
 if(sessions.size-(oldSession?1:0)>=MAX_SESSIONS)return fail(503,'No es posible iniciar otra sesión en este momento.','unavailable');
 const t=crypto.randomBytes(32).toString('hex'),duration=remember?REMEMBER:8*HOUR,newKey=key(t);
 if(oldSession)sessions.delete(oldKey);
 sessions.set(newKey,{expires:now+duration,remember});
 // Las sesiones normales no requieren acceso al disco. Solo guardar si se
 // crea o revoca una sesión persistente; nunca emitir cookie si falla el guardado.
 if(remember||oldSession?.remember){
  try{persist();}catch(error){
   sessions.delete(newKey);if(oldSession)sessions.set(oldKey,oldSession);
   console.error('[SESSION_STORE_ERROR]',JSON.stringify({requestId:req.requestId||null,code:error.code||'SESSION_STORE'}));
   return fail(503,'No se pudo guardar la sesión recordada. Intenta sin Recordarme o contacta al administrador.','session');
  }
 }
 res.cookie(COOKIE,t,{...options,...(remember?{maxAge:duration}:{})});
 if(native)return res.redirect(303,'/index.html');
 res.json({ok:true});
}
module.exports={assertConfigured,guard,login,logout,session,sameOrigin,originAllowed,nativeLogin,loginRedirect};
