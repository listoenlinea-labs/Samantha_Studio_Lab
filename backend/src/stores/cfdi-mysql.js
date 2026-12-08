'use strict';
const crypto=require('node:crypto'),d=require('../services/cfdi'),p=require('../services/cfdi-provider');
const {fault}=p;const pool=require('../config/database');
const q=async(c,s,args=[])=>(await c.execute(s,args))[0];
const fields='id,cuenta_folio,emisor_rfc,serie,folio,receptor_rfc,receptor_nombre,total,estado,proveedor_id,uuid,creado_en,actualizado_en,(xml IS NOT NULL AND pdf IS NOT NULL) archivos';
async function available(){if(!pool)return false;const [r]=await q(pool,"SELECT COUNT(*) n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='ssl_facturas'");return Number(r.n)===1;}
async function ready(){if(!await available())throw fault('CFDI_MIGRATION_REQUIRED',409);}
function validId(id){if(!/^[1-9]\d{0,15}$/.test(String(id)))throw fault('INVALID_INPUT');return String(id);}
async function target(c,id,lock=false){
 const [a]=await q(c,'SELECT id,kind,movement_date,category,concept,amount,voided_at FROM ssl_finance_movements WHERE id=?'+(lock?' FOR UPDATE':''),[validId(id)]);
 if(!a||a.kind!=='INGRESO')throw fault('CFDI_ACCOUNT_NOT_AVAILABLE',404);
 return a;
}
async function find(id,full=false){await ready();const [r]=await q(pool,'SELECT '+(full?'*':fields)+' FROM ssl_facturas WHERE id=?',[validId(id)]);if(!r)throw fault('CFDI_NOT_FOUND',404);return r;}
const like=s=>'%'+String(s||'').slice(0,120).replace(/[=%_]/g,'=$&')+'%';
async function accounts(search){await ready();const s=like(String(search||'').replace(/^ING-\s*/i,''));
 return q(pool,`SELECT CAST(a.id AS CHAR) accountId,a.category category,a.concept concept,a.movement_date movementDate,f.id invoiceId,f.estado invoiceStatus,a.amount total FROM ssl_finance_movements a LEFT JOIN ssl_facturas f ON f.movimiento_id=a.id WHERE a.kind='INGRESO' AND a.voided_at IS NULL AND (CAST(a.id AS CHAR) LIKE ? ESCAPE '=' OR a.category LIKE ? ESCAPE '=' OR a.concept LIKE ? ESCAPE '=') ORDER BY a.id DESC LIMIT 30`,[s,s,s]);}
async function list(search,offset,estado){await ready();if(!Number.isSafeInteger(offset)||offset<0||offset>1000000||!['','TIMBRADA','ENVIANDO','REVISION','ARCHIVOS_PENDIENTES'].includes(estado))throw fault('INVALID_INPUT');const s=like(search);
 const rows=await q(pool,'SELECT '+fields+" FROM ssl_facturas WHERE (cuenta_folio LIKE ? ESCAPE '=' OR receptor_rfc LIKE ? ESCAPE '=' OR receptor_nombre LIKE ? ESCAPE '=' OR uuid LIKE ? ESCAPE '=' OR folio LIKE ? ESCAPE '=')"+(estado?' AND estado=?':'')+' ORDER BY id DESC LIMIT 21 OFFSET ?',[s,s,s,s,s,...(estado?[estado]:[]),offset]);
 const stats=await q(pool,'SELECT estado,COUNT(*) cantidad,COALESCE(SUM(total),0) total FROM ssl_facturas GROUP BY estado');return {items:rows.slice(0,20),hasMore:rows.length>20,stats};}
async function inspect(id,c){await ready();const a=await target(pool,id);const [existing]=await q(pool,'SELECT '+fields+' FROM ssl_facturas WHERE movimiento_id=?',[id]);return {...d.inspect(a),existing:existing||null,enabled:c.ready};}
async function reserve(id,raw,c,user){
 const conn=await pool.getConnection();try{await conn.beginTransaction();const a=await target(conn,id,true);
 const [existing]=await q(conn,'SELECT '+fields+' FROM ssl_facturas WHERE movimiento_id=?',[id]);
 if(existing){if(existing.emisor_rfc!==c.rfc)throw fault('CFDI_ISSUER_MISMATCH',409);await conn.commit();return {existing};}
 const draft=d.prepare(a,raw),folio=crypto.randomBytes(12).toString('hex').toUpperCase(),payload=p.payload(draft,c,folio);
 const result=await q(conn,"INSERT INTO ssl_facturas(movimiento_id,cuenta_folio,emisor_rfc,serie,folio,receptor_rfc,receptor_nombre,total,estado,solicitud,cuenta_huella,creado_por) VALUES(?,?,?,?,?,?,?,?,'ENVIANDO',?,?,?)",[id,'ING-'+id,c.rfc,c.series,folio,draft.receiver.rfc,draft.receiver.name,draft.total,JSON.stringify({...payload,issuerRegime:c.regime}),raw.expectedFingerprint,user]);
 await conn.commit();return {id:result.insertId,payload};}catch(e){await conn.rollback();throw e;}finally{conn.release();}
}
async function archive(row,c,provider,id){
 if(!p.providerId(id)||row.emisor_rfc!==c.rfc)throw fault('CFDI_ISSUER_MISMATCH',409);
 const [xml,pdf]=await Promise.all([provider.file(id,'xml'),provider.file(id,'pdf')]),uuid=p.xmlInfo(xml,row);
 if(row.uuid&&row.uuid.toUpperCase()!==uuid||row.proveedor_id&&row.proveedor_id!==id)throw fault('CFDI_XML_MISMATCH',409);
 await q(pool,"UPDATE ssl_facturas SET estado='TIMBRADA',proveedor_id=?,uuid=?,xml=?,pdf=? WHERE id=? AND estado IN ('ENVIANDO','REVISION','ARCHIVOS_PENDIENTES')",[id,uuid,xml,pdf,row.id]);return find(row.id);
}
async function issue(id,raw,c,user,provider=p.client(c)){
 await ready();if(!c.ready)throw fault('CFDI_CONFIG_REQUIRED',409);if(raw?.confirm!==true)throw fault('CFDI_CONFIRM_REQUIRED');
 await provider.profile();const r=await reserve(id,raw,c,user);if(r.existing)return r.existing;
 let response;
 try{response=await provider.stamp(r.payload);const uuid=response?.Complement?.TaxStamp?.Uuid;if(!p.providerId(response?.Id)||!p.UUID.test(uuid||''))throw fault('CFDI_PROVIDER_RESPONSE',502);
 await q(pool,"UPDATE ssl_facturas SET estado='ARCHIVOS_PENDIENTES',proveedor_id=?,uuid=? WHERE id=? AND estado='ENVIANDO'",[response.Id,uuid.toUpperCase(),r.id]);
 }catch{await q(pool,"UPDATE ssl_facturas SET estado='REVISION' WHERE id=? AND estado='ENVIANDO'",[r.id]);return find(r.id);}
 try{return await archive(await find(r.id,true),c,provider,response.Id);}catch{return find(r.id);}
}
async function recover(id,pid,c,provider=p.client(c)){if(!c.ready)throw fault('CFDI_CONFIG_REQUIRED',409);const row=await find(id,true);if(row.estado==='TIMBRADA')return find(id);if(row.estado==='ENVIANDO'&&Date.now()-new Date(row.actualizado_en).getTime()<600000)throw fault('CFDI_IN_PROGRESS',409);await provider.profile();return archive(row,c,provider,row.proveedor_id||pid);}
async function guardAccount(conn,id){
 if(!id)return;
 // Called under the same account lock as reserve. Existing invoices remain protected even if live mode is off.
 try{const [r]=await q(conn,'SELECT id FROM ssl_facturas WHERE movimiento_id=? FOR UPDATE',[id]);if(r)throw fault('CFDI_ACCOUNT_LOCKED',409);}
 catch(e){if(e.code!=='ER_NO_SUCH_TABLE'||process.env.CFDI_LIVE_ENABLED==='true')throw e;}
}
module.exports={available,accounts,list,inspect,issue,recover,find,guardAccount};
