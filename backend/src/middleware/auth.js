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
function sameOrigin(req){
 const site=req.get('sec-fetch-site');if(site&&site!=='same-origin'&&site!=='none')return false;
 const origin=req.get('origin');if(!origin)return true;
 try{const u=new URL(origin);return u.host===req.get('host')&&u.protocol===(production?'https:':u.protocol)&&['http:','https:'].includes(u.protocol);}catch{return false;}
}
function guard(req,res,next){
 if(!production)return next();
 res.set('Cache-Control','private, no-store');
 const safe=['GET','HEAD','OPTIONS'].includes(req.method);
 if(!safe&&!sameOrigin(req))return res.status(403).json({ok:false,mensaje:'Origen no permitido.'});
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
 const fail=(code,mensaje)=>native?res.redirect(303,'/login.html?error=login'):res.status(code).json({ok:false,mensaje});
 if(typeof user!=='string'||typeof pass!=='string'||user.length>254||pass.length>1024||typeof remember!=='boolean')return fail(400,'Revisa tus datos de acceso.');
 if(!username||!password)return fail(503,'El acceso todavía no está configurado.');
 const userOk=equal(user,username),passOk=equal(pass,password);
 if(!userOk||!passOk)return fail(401,'Usuario o contraseña incorrectos.');
 const now=Date.now();for(const [k,s] of sessions)if(s.expires<=now)sessions.delete(k);
 const old=token(req);if(old)sessions.delete(key(old));
 if(sessions.size>=MAX_SESSIONS)return fail(503,'No es posible iniciar otra sesión en este momento.');
 const t=crypto.randomBytes(32).toString('hex'),duration=remember?REMEMBER:8*HOUR;
 sessions.set(key(t),{expires:now+duration,remember});
 persist();
 res.cookie(COOKIE,t,{...options,...(remember?{maxAge:duration}:{})});
 if(native)return res.redirect(303,'/index.html');
 res.json({ok:true});
}
module.exports={assertConfigured,guard,login,logout,session,sameOrigin};
