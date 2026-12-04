'use strict';
const router=require('express').Router();
const pool=require('../config/database');
// One shared clinic identity, matching the existing single server-side SITE_USER.
// UI role switching is not independent account authorization.
router.get('/',async(req,res,next)=>{
 try{
  res.set('Cache-Control','private, no-store');
  const [rows]=await pool.execute('SELECT foto, mime FROM ssl_profile_photo WHERE id = 1');
  if(!rows.length)return res.status(404).json({ok:false,mensaje:'Sin foto de perfil.'});
  res.set('X-Content-Type-Options','nosniff');res.type('image/jpeg').send(rows[0].foto);
 }catch(err){next(err)}
});
router.put('/',async(req,res,next)=>{
 try{
  res.set('Cache-Control','private, no-store');
  const input=req.body?.photo_data;
  const match=typeof input==='string'&&input.length<=700000&&/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(input);
  if(!match)return res.status(400).json({ok:false,mensaje:'Selecciona una fotografía válida.'});
  const bytes=Buffer.from(match[1],'base64');
  if(bytes.length<20||bytes.length>512*1024||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes[bytes.length-2]!==255||bytes[bytes.length-1]!==217)return res.status(400).json({ok:false,mensaje:'La fotografía debe ser JPEG de hasta 512 KB.'});
  await pool.execute('INSERT INTO ssl_profile_photo (id,foto,mime) VALUES (1,?,?) ON DUPLICATE KEY UPDATE foto=VALUES(foto),mime=VALUES(mime)',[bytes,'image/jpeg']);
  res.json({ok:true});
 }catch(err){next(err)}
});
router.delete('/',async(req,res,next)=>{
 try{res.set('Cache-Control','private, no-store');await pool.execute('DELETE FROM ssl_profile_photo WHERE id=1');res.json({ok:true});}catch(err){next(err)}
});
module.exports=router;
