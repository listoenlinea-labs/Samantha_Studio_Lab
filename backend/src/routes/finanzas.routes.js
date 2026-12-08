'use strict';
const express=require('express');
const pool=require('../config/database');
const router=express.Router();
const mexicoDate=()=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day;};
const cents=v=>Math.round(Number(v||0)*100);
const asMoney=v=>v/100;
const invalid=(res,m)=>res.status(400).json({ok:false,mensaje:m});
const goodYear=y=>Number.isInteger(y)&&y>=2000&&y<=2100;
function dateValid(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+'T12:00:00Z');return !Number.isNaN(+d)&&d.toISOString().slice(0,10)===s;}
router.get('/resumen',async(req,res,next)=>{
 try{
 const year=Number(req.query.anio||mexicoDate().slice(0,4));if(!goodYear(year))return invalid(res,'Año inválido.');
 const start=year+'-01-01',end=(year+1)+'-01-01';
 const [[previous],[rows],[categories]]=await Promise.all([
  pool.query("SELECT COALESCE(SUM(CASE WHEN kind='INGRESO' THEN amount ELSE -amount END),0) AS balance FROM ssl_finance_movements WHERE voided_at IS NULL AND movement_date < ?",[start]),
  pool.query("SELECT MONTH(movement_date) AS mes, kind, SUM(amount) AS total FROM ssl_finance_movements WHERE voided_at IS NULL AND movement_date >= ? AND movement_date < ? GROUP BY MONTH(movement_date),kind",[start,end]),
  pool.query("SELECT MONTH(movement_date) AS mes,kind,category,SUM(amount) AS total FROM ssl_finance_movements WHERE voided_at IS NULL AND movement_date >= ? AND movement_date < ? GROUP BY MONTH(movement_date),kind,category ORDER BY total DESC",[start,end])
 ]);
 let balance=cents(previous[0].balance);const months=Array.from({length:12},(_,i)=>{const m=i+1;const income=cents(rows.find(r=>Number(r.mes)===m&&r.kind==='INGRESO')?.total),expense=cents(rows.find(r=>Number(r.mes)===m&&r.kind==='EGRESO')?.total),opening=balance;balance+=income-expense;return {mes:m,ingresos:asMoney(income),egresos:asMoney(expense),anterior:asMoney(opening),resultado:asMoney(income-expense),disponible:asMoney(balance),categorias:categories.filter(r=>Number(r.mes)===m).map(r=>({tipo:r.kind,categoria:r.category,total:asMoney(cents(r.total))}))};});
 res.json({anio:year,meses:months});
 }catch(e){next(e);}
});
router.get('/movimientos',async(req,res,next)=>{
 try{
 const year=Number(req.query.anio),month=Number(req.query.mes),page=Number(req.query.pagina||1),limit=Number(req.query.limite||5);
 if(!goodYear(year)||!Number.isInteger(month)||month<1||month>12||!Number.isInteger(page)||page<1||page>100000||![3,5,10].includes(limit))return invalid(res,'Periodo o paginación inválidos.');
 const start=year+'-'+String(month).padStart(2,'0')+'-01';
 const where=['movement_date >= ?','movement_date < DATE_ADD(?,INTERVAL 1 MONTH)'],args=[start,start];
 if(['INGRESO','EGRESO'].includes(req.query.tipo)){where.push('kind=?');args.push(req.query.tipo);}
 if(req.query.categoria){where.push('category=?');args.push(String(req.query.categoria).slice(0,100));}
 if(req.query.estado==='ACTIVO')where.push('voided_at IS NULL');else if(req.query.estado==='ANULADO')where.push('voided_at IS NOT NULL');
 const q=String(req.query.buscar||'').trim().slice(0,100);if(q){where.push('(concept LIKE ? OR category LIKE ?)');args.push('%'+q+'%','%'+q+'%');}
 const clause=where.join(' AND ');const [[count],[items]]=await Promise.all([pool.query('SELECT COUNT(*) AS total FROM ssl_finance_movements WHERE '+clause,args),pool.query("SELECT id,kind,DATE_FORMAT(movement_date,'%Y-%m-%d') AS fecha,category,concept,amount,voided_at,void_reason FROM ssl_finance_movements WHERE "+clause+' ORDER BY movement_date DESC,id DESC LIMIT ? OFFSET ?',[...args,limit,(page-1)*limit])]);res.json({total:Number(count[0].total),items});
 }catch(e){next(e);}
});
router.post('/movimientos',async(req,res,next)=>{
 try{
 const {tipo,fecha,categoria,concepto,monto,requestKey}=req.body||{};const amount=String(monto??'');
 if(!['INGRESO','EGRESO'].includes(tipo)||typeof fecha!=='string'||!dateValid(fecha)||!goodYear(Number(fecha.slice(0,4)))||fecha>mexicoDate()||typeof categoria!=='string'||!categoria.trim()||categoria.length>100||typeof concepto!=='string'||!concepto.trim()||concepto.length>250||!/^\d{1,10}(\.\d{1,2})?$/.test(amount)||Number(amount)<=0||typeof requestKey!=='string'||!/^[0-9a-f-]{36}$/i.test(requestKey))return invalid(res,'Revisa fecha, categoría, concepto e importe.');
 const [result]=await pool.query('INSERT INTO ssl_finance_movements (request_key,kind,movement_date,category,concept,amount) VALUES (?,?,?,?,?,?) ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)',[requestKey,tipo,fecha,categoria.trim(),concepto.trim(),amount]);res.status(201).json({ok:true,id:result.insertId});
 }catch(e){next(e);}
});
router.post('/movimientos/:id/anular',async(req,res,next)=>{
 try{const id=Number(req.params.id),reason=String(req.body?.motivo||'').trim();if(!Number.isSafeInteger(id)||id<1||!reason||reason.length>250)return invalid(res,'Indica el motivo de anulación.');
 const conn=await pool.getConnection();try{await conn.beginTransaction();const [rows]=await conn.execute('SELECT id,voided_at FROM ssl_finance_movements WHERE id=? FOR UPDATE',[id]);if(!rows.length||rows[0].voided_at){await conn.rollback();return res.status(409).json({ok:false,mensaje:'Movimiento inexistente o ya anulado.'});}await require('../stores/cfdi-mysql').guardAccount(conn,id);await conn.execute('UPDATE ssl_finance_movements SET voided_at=CURRENT_TIMESTAMP,void_reason=? WHERE id=?',[reason,id]);await conn.commit();res.json({ok:true});}catch(err){await conn.rollback();if(err.code==='CFDI_ACCOUNT_LOCKED')return res.status(409).json({ok:false,mensaje:'Este ingreso tiene una solicitud fiscal. Consulta Facturación antes de anular.'});throw err;}finally{conn.release();}}catch(e){next(e);}
});
module.exports=router;
