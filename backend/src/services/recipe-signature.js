'use strict';
const crypto=require('node:crypto'),scrypt=require('node:util').promisify(crypto.scrypt);
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const cedulaOf=v=>String(v??'').trim().toUpperCase().replace(/\s+/g,'');
const nameOf=v=>String(v??'').trim().replace(/\s+/g,' ');
const sameName=(a,b)=>nameOf(a).normalize('NFC').toLocaleLowerCase('es-MX')===nameOf(b).normalize('NFC').toLocaleLowerCase('es-MX');
function identity(raw){
 const cedula=cedulaOf(raw?.cedula),profesional=nameOf(raw?.profesional);
 if(!/^[A-Z0-9-]{4,60}$/.test(cedula)||profesional.length<3||profesional.length>160||/[\x00-\x1f\x7f]/.test(profesional))throw fail('Escribe el nombre y la cédula del profesional.');
 return {cedula,profesional};
}
function validateStrokes(raw){
 if(raw?.consent!==true||!Array.isArray(raw.strokes)||!raw.strokes.length||raw.strokes.length>100)throw fail('Dibuja tu firma y confirma su autorización.');
 let count=0;
 const strokes=raw.strokes.map(line=>{
  if(!Array.isArray(line)||!line.length||(count+=line.length)>5000)throw fail('Firma inválida o demasiado extensa.');
  return line.map(p=>{
   if(!Array.isArray(p)||p.length!==2||p.some(n=>typeof n!=='number'||!Number.isFinite(n)||n<0||n>1))throw fail('Firma inválida.');
   return p.map(n=>Math.round(n*10000)/10000);
  });
 });
 const points=strokes.flat();if(!points.some(p=>Math.hypot(p[0]-points[0][0],p[1]-points[0][1])>.02))throw fail('Dibuja una firma antes de guardarla.');
 return strokes;
}
function fitPaths(strokes,box){
 const all=strokes.flat(),xs=all.map(p=>p[0]*640),ys=all.map(p=>p[1]*240),minX=Math.min(...xs),minY=Math.min(...ys),w=Math.max(1,Math.max(...xs)-minX),h=Math.max(1,Math.max(...ys)-minY);
 const s=Math.min((box.width-6)/w,(box.height-6)/h),x=box.x+(box.width-w*s)/2,y=box.y+(box.height-h*s)/2;
 return strokes.map(line=>line.map(p=>[x+(p[0]*640-minX)*s,y+(p[1]*240-minY)*s]));
}
function password(raw){if(typeof raw!=='string'||raw.length<8||raw.length>128)throw fail('Usa una clave personal de entre 8 y 128 caracteres.');return raw;}
async function hashKey(key){const salt=crypto.randomBytes(16).toString('hex');return salt+':'+(await scrypt(key,salt,64)).toString('hex');}
async function verifyKey(key,stored){const [salt,digest]=String(stored||'').split(':');if(!/^[a-f0-9]{32}$/.test(salt)||!/^[a-f0-9]{128}$/.test(digest))return false;return crypto.timingSafeEqual(await scrypt(key,salt,64),Buffer.from(digest,'hex'));}
const publicRow=row=>({cedula:row.cedula,profesional:row.profesional,strokes:typeof row.trazos==='string'?JSON.parse(row.trazos):row.trazos,version:row.version});
function createService(pool){
 const unlocked=new WeakMap();
 async function find(cedula){const [rows]=await pool.query('SELECT cedula,profesional,trazos,clave_hash,version FROM recetas_firmas WHERE cedula=?',[cedula]);return rows[0]||null;}
 const lock=session=>{if(session)unlocked.delete(session);};
 async function active(session){
  const grant=session&&unlocked.get(session);if(!grant||grant.until<=Date.now()){lock(session);return null;}
  const row=await find(grant.cedula);if(!row||row.version!==grant.version){lock(session);return null;}return publicRow(row);
 }
 function grant(session,row){unlocked.set(session,{cedula:row.cedula,version:row.version,until:Date.now()+8*3600000});return publicRow(row);}
 async function register(session,raw){
  const who=identity(raw),key=password(raw.clave),strokes=validateStrokes(raw),old=await find(who.cedula);
  if(old&&(!sameName(who.profesional,old.profesional)||!await verifyKey(key,old.clave_hash)))throw fail('Nombre, cédula o clave personal incorrectos.',403);
  const version=crypto.randomBytes(32).toString('hex'),encoded=JSON.stringify(strokes),hash=old?.clave_hash||await hashKey(key);
  if(old){const [result]=await pool.query('UPDATE recetas_firmas SET trazos=?,version=? WHERE cedula=? AND version=?',[encoded,version,who.cedula,old.version]);if(!result.affectedRows)throw fail('La firma cambió. Vuelve a intentarlo.',409);}
  else await pool.query('INSERT INTO recetas_firmas (cedula,profesional,trazos,clave_hash,version) VALUES (?,?,?,?,?)',[who.cedula,who.profesional,encoded,hash,version]);
  return grant(session,{...who,profesional:old?.profesional||who.profesional,trazos:encoded,version});
 }
 async function activate(session,raw){
  const who=identity(raw),key=password(raw.clave),row=await find(who.cedula);
  if(!row||!sameName(who.profesional,row.profesional)||!await verifyKey(key,row.clave_hash))throw fail('Nombre, cédula o clave personal incorrectos.',403);
  return grant(session,row);
 }
 async function resolve(session,d,previous,expected){
  const current=await active(session),cedula=cedulaOf(d.cedula);
  if(previous?.firma_cedula&&(!current||current.cedula!==previous.firma_cedula||cedula&&cedula!==current.cedula))throw fail('Para editar una receta firmada, activa la firma del profesional que la emitió.',403);
  if(current&&(!cedula||cedula===current.cedula)){
   if(d.profesional&&!sameName(d.profesional,current.profesional))throw fail('El nombre profesional no coincide con la firma activa.',409);
   if(expected!==current.version)throw fail('La firma activa cambió. Actualiza Recetas antes de emitir.',409);
   return current;
  }
  if(cedula&&await find(cedula))throw fail('Activa la firma de ese profesional antes de emitir la receta.',403);
  if(expected)throw fail('La firma ya no está activa. Vuelve a activarla.',409);
  return null;
 }
 return {active,register,activate,lock,resolve};
}
module.exports={createService,validateStrokes,fitPaths,identity,cedulaOf,sameName};
