const express=require('express');
const rateLimit=require('express-rate-limit');
const auth=require('../middleware/auth');
const router=express.Router();
router.post('/login',express.urlencoded({extended:false,limit:'8kb'}),rateLimit({windowMs:15*60*1000,limit:8,skipSuccessfulRequests:true,requestWasSuccessful:(_req,res)=>res.statusCode<300||(res.statusCode===303&&res.getHeader('Location')==='/index.html'),standardHeaders:'draft-8',legacyHeaders:false,message:{ok:false,mensaje:'Demasiados intentos. Intenta nuevamente en unos minutos.'}}),auth.login);
router.get('/me',(req,res)=>{res.set('Cache-Control','private, no-store');res.status(auth.session(req)?200:401).json({ok:!!auth.session(req)});});
router.post('/logout',(req,res)=>{if(!auth.sameOrigin(req))return res.status(403).json({ok:false});auth.logout(req,res);res.set('Cache-Control','private, no-store');res.json({ok:true});});
module.exports=router;
