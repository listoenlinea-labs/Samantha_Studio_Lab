'use strict';
const crypto=require('node:crypto');
const {fault}=require('./cfdi-provider');
const clean=v=>typeof v==='string'?v.trim():'';
function config(env=process.env){
 const c={enabled:env.CFDI_LIVE_ENABLED==='true',rfc:clean(env.CFDI_ISSUER_RFC).toUpperCase(),regime:clean(env.CFDI_ISSUER_REGIME),zip:clean(env.CFDI_EXPEDITION_ZIP),series:clean(env.CFDI_SERIES),user:clean(env.CFDI_FACTURAMA_USER),password:env.CFDI_FACTURAMA_PASSWORD||''};
 c.configured=/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(c.rfc)&&!['XAXX010101000','XEXX010101000','EKU9003173C9'].includes(c.rfc)&&/^\d{3}$/.test(c.regime)&&/^\d{5}$/.test(c.zip)&&/^[A-Z0-9-]{1,25}$/.test(c.series)&&!!c.user&&!!c.password;
 c.ready=c.enabled&&c.configured&&env.NODE_ENV==='production'&&typeof env.CFDI_ACCESS_KEY==='string'&&env.CFDI_ACCESS_KEY.length>=16;return c;
}
// Samantha's independent ledger does not store patient, settlement or payment method.
// Only active income is eligible for review, never a budget or an expense.
function inspect(a){
 const total=Math.round(Number(a.amount)*100),blockers=[];
 if(a.kind!=='INGRESO'||a.voided_at||!Number.isSafeInteger(total)||total<=0)blockers.push('CFDI_ACCOUNT_NOT_READY');
 const fingerprint=crypto.createHash('sha256').update(JSON.stringify([String(a.id),a.kind,a.movement_date,a.category,a.concept,String(a.amount),a.voided_at||null])).digest('hex');
 return {fingerprint,total:total/100,paymentMethod:'Por confirmar con comprobante',paymentForms:['01','03','04','28'],blockers,lines:[{id:String(a.id),concept:a.category,quantity:1,unitPrice:total/100,tax:null}]};
}
function receiver(raw){
 const r={rfc:clean(raw?.rfc).toUpperCase(),name:clean(raw?.name).toUpperCase(),zip:clean(raw?.zip),regime:clean(raw?.regime),use:clean(raw?.use).toUpperCase()};
 if(!/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(r.rfc)||['XAXX010101000','XEXX010101000'].includes(r.rfc)||!r.name||r.name.length>254||/[|\x00-\x1f\x7f]/.test(r.name)||!/^\d{5}$/.test(r.zip)||!/^\d{3}$/.test(r.regime)||!/^(?:G0[1-3]|I0[1-8]|D0[1-9]|D10|S01)$/.test(r.use))throw fault('CFDI_RECEIVER_INVALID');return r;
}
function prepare(a,raw){
 const info=inspect(a);
 if(raw?.confirm!==true||raw.settled!==true)throw fault('CFDI_CONFIRM_REQUIRED');
 if(raw.expectedFingerprint!==info.fingerprint)throw fault('CFDI_ACCOUNT_CHANGED',409);
 if(info.blockers.length)throw fault(info.blockers[0],409);
 const customer=receiver(raw.receiver),l=raw.line||{},description=clean(l.description);
 if(!/^\d{8}$/.test(clean(l.product))||!/^[A-Z0-9]{2,3}$/.test(clean(l.unit).toUpperCase())||!['iva16','iva0','exento','noobjeto'].includes(l.tax)||!description||description.length>180||/[|\x00-\x1f\x7f]/.test(description))throw fault('CFDI_LINE_INVALID');
 if(!info.paymentForms.includes(raw.paymentForm))throw fault('CFDI_PAYMENT_REVIEW');
 const gross=Math.round(Number(a.amount)*100),base=l.tax==='iva16'?Math.round(gross/1.16):gross,tax=l.tax==='iva16'?Math.round(base*.16):0;
 if(base+tax!==gross)throw fault('CFDI_TOTAL_MISMATCH',409);
 return {receiver:customer,paymentForm:raw.paymentForm,lines:[{description,quantity:1,unitPrice:base/100,productCode:l.product,unitCode:l.unit.toUpperCase(),taxTreatment:l.tax,subtotal:base/100,tax:tax/100,total:gross/100}],total:gross/100};
}
module.exports={config,inspect,prepare,receiver};
