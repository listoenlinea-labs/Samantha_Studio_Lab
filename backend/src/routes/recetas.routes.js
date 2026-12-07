'use strict';
const express=require('express'),crypto=require('node:crypto'),pool=require('../config/database');
const {mexicoDay,ageAt,plainBlocks,normalize,pdfOf}=require('../services/recipe-document');
const {whereFor,patientName}=require('../services/recipe-history-query');
const router=express.Router();
const validId=id=>/^[1-9]\d{0,14}$/.test(String(id));
const run=fn=>async(req,res,next)=>{try{res.set('Cache-Control','private, no-store');await fn(req,res);}catch(e){next(e);}};
const fail=(res,status,mensaje)=>res.status(status).json({ok:false,mensaje});
const auth=require('../middleware/auth'),rateLimit=require('express-rate-limit');
const signing=require('../services/recipe-signature').createService(pool);
const signatureLimit=rateLimit({windowMs:15*60*1000,limit:12,standardHeaders:'draft-8',legacyHeaders:false,message:{ok:false,mensaje:'Demasiados intentos de firma. Intenta más tarde.'}});
const signingSession=(req,res)=>auth.session(req,res);
function signatureRoute(fn){return run(async(req,res)=>{const s=signingSession(req,res);if(!s)return fail(res,401,'Inicia sesión en el consultorio para registrar o activar tu firma.');try{await fn(req,res,s);}catch(e){if(e.status)return fail(res,e.status,e.message);throw e;}});}
router.get('/firma',run(async(req,res)=>{const s=signingSession(req,res);if(!s&&process.env.NODE_ENV==='production')return fail(res,401,'Inicia sesión en el consultorio.');res.json({ok:true,firma:await signing.active(s)});}));
router.put('/firma',signatureLimit,signatureRoute(async(req,res,s)=>res.json({ok:true,firma:await signing.register(s,req.body)})));
router.post('/firma/activar',signatureLimit,signatureRoute(async(req,res,s)=>res.json({ok:true,firma:await signing.activate(s,req.body)})));
router.post('/firma/bloquear',signatureRoute(async(req,res,s)=>{signing.lock(s);res.json({ok:true});}));
const fields="r.id_receta AS idReceta,r.id_paciente AS idPaciente,r.folio,r.titulo,r.profesional,r.cedula,r.diagnostico,r.created_at AS creadoAt,DATE_FORMAT(r.fecha_receta,'%Y-%m-%d') AS fecha,"+patientName+" AS paciente";
async function patient(id){
 const [rows]=await pool.query("SELECT id_paciente AS idPaciente,CONCAT_WS(' ',nombres,apellido_paterno,apellido_materno) AS paciente,DATE_FORMAT(fecha_nacimiento,'%Y-%m-%d') AS nacimiento FROM pacientes WHERE id_paciente=? LIMIT 1",[id]);return rows[0];
}
async function detail(id){
 const [rows]=await pool.query('SELECT '+fields+",r.texto,r.formato_json,r.version,r.firma_cedula,r.firma_version,DATE_FORMAT(p.fecha_nacimiento,'%Y-%m-%d') AS nacimiento FROM recetas_clinicas r JOIN pacientes p ON p.id_paciente=r.id_paciente WHERE r.id_receta=? LIMIT 1",[id]);
 const r=rows[0];if(!r)return null;const {formato_json,texto,...meta}=r;
 const blocks=formato_json?(typeof formato_json==='string'?JSON.parse(formato_json):formato_json):plainBlocks(texto);
 return {...meta,blocks};
}
async function list(req,res,id=null){
 const q=String(req.query.q??'').trim().slice(0,180),size=Number(req.query.size)===3?3:5;
 const requested=Math.max(1,Math.min(1000000,Math.floor(Number(req.query.page)||1)));
 const {where,params}=whereFor(q,id);
 const [counts]=await pool.query('SELECT COUNT(*) AS total'+where,params),total=Number(counts[0]?.total||0),pages=Math.max(1,Math.ceil(total/size)),page=Math.min(requested,pages);
 const [items]=await pool.query('SELECT '+fields+where+' ORDER BY r.id_receta DESC LIMIT ? OFFSET ?',[...params,size,(page-1)*size]);
 res.json({ok:true,items,total,page,pages});
}
router.get('/',run((req,res)=>list(req,res)));
router.get('/pacientes/:id',run((req,res)=>validId(req.params.id)?list(req,res,req.params.id):fail(res,400,'Paciente inválido.')));
router.get('/pacientes/:id/datos',run(async(req,res)=>{
 if(!validId(req.params.id))return fail(res,400,'Paciente inválido.');
 const p=await patient(req.params.id);if(!p)return fail(res,404,'Paciente no encontrado.');
 const fecha=mexicoDay();res.json({ok:true,...p,fecha,edad:ageAt(p.nacimiento,fecha)});
}));
async function documentData(req,res,id,previous=null){
 const d=normalize(req.body);if(!d){fail(res,400,'Revisa las indicaciones, el formato y los datos profesionales.');return null;}
 const p=await patient(id);if(!p){fail(res,404,'Paciente no encontrado.');return null;}
 const fecha=mexicoDay(),edad=ageAt(p.nacimiento,fecha);
 if(!edad){fail(res,400,'Registra una fecha de nacimiento válida en el expediente del paciente.');return null;}
 try{
  const firma=await signing.resolve(signingSession(req,res),d,previous,req.body?.firmaVersion);
  return {...d,...(firma?{profesional:firma.profesional,cedula:firma.cedula,firma}:{}),paciente:previous?previous.paciente:p.paciente,fecha,edad};
 }catch(e){if(e.status){fail(res,e.status,e.message);return null;}throw e;}
}
router.post('/pacientes/:id',run(async(req,res)=>{
 if(!validId(req.params.id))return fail(res,400,'Paciente inválido.');
 const d=await documentData(req,res,req.params.id);if(!d)return;
 const folio='SSL-RX-'+d.fecha.replace(/-/g,'')+'-'+crypto.randomBytes(5).toString('hex').toUpperCase();
 const titulo=d.texto.split('\n').find(x=>x.trim()).trim().slice(0,120);
 const pdf=await pdfOf({...d,folio});
 const [r]=await pool.query('INSERT INTO recetas_clinicas (id_paciente,folio,titulo,texto,profesional,cedula,pdf_documento,diagnostico,formato_json,fecha_receta,paciente_nombre,firma_cedula,firma_version) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',[req.params.id,folio,titulo,d.texto,d.profesional||null,d.cedula||null,pdf,d.diagnostico||null,JSON.stringify(d.blocks),d.fecha,d.paciente,d.firma?.cedula||null,d.firma?.version||null]);
 res.status(201).json({ok:true,idReceta:r.insertId,folio});
}));
router.post('/pacientes/:id/preview',run(async(req,res)=>{
 if(!validId(req.params.id))return fail(res,400,'Paciente inválido.');
 const d=await documentData(req,res,req.params.id);if(!d)return;
 res.type('application/pdf').end(await pdfOf({...d,folio:'VISTA PREVIA'}));
}));
router.post('/:id/preview',run(async(req,res)=>{
 if(!validId(req.params.id))return fail(res,400,'Receta inválida.');
 const r=await detail(req.params.id);if(!r)return fail(res,404,'Receta no encontrada.');
 const d=await documentData(req,res,r.idPaciente,r);if(!d)return;
 res.type('application/pdf').end(await pdfOf({...d,folio:r.folio}));
}));
router.get('/:id',run(async(req,res)=>{
 if(!validId(req.params.id))return fail(res,400,'Receta inválida.');
 const r=await detail(req.params.id);if(!r)return fail(res,404,'Receta no encontrada.');
 const fecha=mexicoDay();res.json({ok:true,...r,fechaActual:fecha,edad:ageAt(r.nacimiento,fecha)});
}));
router.put('/:id',run(async(req,res)=>{
 if(!validId(req.params.id))return fail(res,400,'Receta inválida.');
 const r=await detail(req.params.id);if(!r)return fail(res,404,'Receta no encontrada.');
 if(req.body?.version!==Number(r.version))return fail(res,409,'La receta cambió. Vuelve a abrir la edición.');
 if(req.body.idPaciente!==undefined&&String(req.body.idPaciente)!==String(r.idPaciente))return fail(res,400,'No se puede cambiar el paciente de una receta.');
 const d=await documentData(req,res,r.idPaciente,r);if(!d)return;
 const pdf=await pdfOf({...d,folio:r.folio}),titulo=d.texto.split('\n').find(x=>x.trim()).trim().slice(0,120);
 const [result]=await pool.query('UPDATE recetas_clinicas SET titulo=?,texto=?,profesional=?,cedula=?,pdf_documento=?,diagnostico=?,formato_json=?,fecha_receta=?,paciente_nombre=?,firma_cedula=?,firma_version=?,version=version+1 WHERE id_receta=? AND version=?',[titulo,d.texto,d.profesional||null,d.cedula||null,pdf,d.diagnostico||null,JSON.stringify(d.blocks),d.fecha,d.paciente,d.firma?.cedula||null,d.firma?.version||null,req.params.id,r.version]);
 if(!result.affectedRows)return fail(res,409,'La receta cambió. Vuelve a abrir la edición.');
 res.json({ok:true,idReceta:r.idReceta,folio:r.folio});
}));
router.get('/:id/pdf',run(async(req,res)=>{
 if(!validId(req.params.id))return fail(res,400,'Receta inválida.');
 const [rows]=await pool.query('SELECT folio,pdf_documento FROM recetas_clinicas WHERE id_receta=? LIMIT 1',[req.params.id]);
 if(!rows.length)return fail(res,404,'Receta no encontrada.');
 res.set({'Content-Type':'application/pdf','Content-Disposition':'inline; filename="'+rows[0].folio+'.pdf"','X-Content-Type-Options':'nosniff'});res.end(rows[0].pdf_documento);
}));
router.delete('/:id',run(async(req,res)=>{
 if(!validId(req.params.id))return fail(res,400,'Receta inválida.');
 const [r]=await pool.query('DELETE FROM recetas_clinicas WHERE id_receta=?',[req.params.id]);if(!r.affectedRows)return fail(res,404,'Receta no encontrada.');res.json({ok:true});
}));
module.exports=router;
