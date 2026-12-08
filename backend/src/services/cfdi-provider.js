'use strict';
const fault=(code,status=400)=>Object.assign(new Error(code),{code,status});
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const providerId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,120}$/.test(v);
const parse=v=>typeof v==='string'?JSON.parse(v):v;
function payload(d,c,folio){
 return {NameId:'1',Serie:c.series,Folio:folio,CfdiType:'I',Currency:'MXN',PaymentForm:d.paymentForm,PaymentMethod:'PUE',ExpeditionPlace:c.zip,Exportation:'01',Receiver:{Rfc:d.receiver.rfc,Name:d.receiver.name,FiscalRegime:d.receiver.regime,TaxZipCode:d.receiver.zip,CfdiUse:d.receiver.use},Items:d.lines.map(l=>{
  const item={ProductCode:l.productCode,Description:l.description,UnitCode:l.unitCode,UnitPrice:l.unitPrice,Quantity:l.quantity,Subtotal:l.subtotal,TaxObject:l.taxTreatment==='noobjeto'?'01':'02',Total:l.total};
  if(l.taxTreatment!=='noobjeto')item.Taxes=[{Name:l.taxTreatment==='exento'?'IVA Exento':'IVA',Base:l.subtotal,Rate:l.taxTreatment==='iva16'?.16:0,Total:l.tax,IsRetention:false}];
  return item;
 })};
}
function client(c,request=fetch){
 async function call(path,body){
  if(!c.ready)throw fault('CFDI_CONFIG_REQUIRED',409);
  const response=await request('https://api.facturama.mx'+path,{method:body===undefined?'GET':'POST',redirect:'error',signal:AbortSignal.timeout(25000),headers:{Authorization:'Basic '+Buffer.from(c.user+':'+c.password).toString('base64'),Accept:'application/json','Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
  if(!response.ok)throw fault('CFDI_PROVIDER_HTTP',502);
  return response.json();
 }
 async function profile(){const p=await call('/account/UserInfo');if(p.Rfc!==c.rfc||String(p.FiscalRegime)!==c.regime||p.HasRegistered!==true)throw fault('CFDI_ISSUER_MISMATCH',409);}
 async function file(id,format){
  if(!providerId(id)||!['pdf','xml'].includes(format))throw fault('CFDI_PROVIDER_RESPONSE',502);
  const d=await call('/cfdi/'+format+'/issued/'+encodeURIComponent(id));
  if(d.ContentEncoding!=='base64'||typeof d.Content!=='string'||d.Content.length>12*1024*1024||!/^[A-Za-z0-9+/]+={0,2}$/.test(d.Content))throw fault('CFDI_PROVIDER_RESPONSE',502);
  const b=Buffer.from(d.Content,'base64');if(!b.length||format==='pdf'&&b.subarray(0,5).toString()!=='%PDF-')throw fault('CFDI_PROVIDER_RESPONSE',502);return b;
 }
 return {profile,stamp:p=>call('/3/cfdis',p),file};
}
// Provider XML is trusted only as returned over authenticated HTTPS. Check identity and totals
// before associating it; this is not an independent cryptographic validation of SAT seals.
function xmlInfo(buf,row){
 const x=buf.toString('utf8');if(/<!DOCTYPE|<!ENTITY/i.test(x))throw fault('CFDI_XML_MISMATCH',409);
 const tag=n=>{const m=x.match(new RegExp('<(?:[\\w.-]+:)?'+n+'\\b([^>]*?)\\/?>','i'));if(!m)throw fault('CFDI_XML_MISMATCH',409);return m[1];};
 const attr=(s,n)=>{const m=s.match(new RegExp('(?:^|\\s)'+n+'\\s*=\\s*(["\'])(.*?)\\1','i'));return m?m[2]:'';};
 const a=tag('Comprobante'),em=tag('Emisor'),re=tag('Receptor'),t=tag('TimbreFiscalDigital'),uuid=attr(t,'UUID').toUpperCase();
 const expected=parse(row.solicitud);
 if(!UUID.test(uuid)||!attr(t,'SelloSAT')||!attr(t,'SelloCFD')||attr(a,'Version')!=='4.0'||attr(a,'TipoDeComprobante')!=='I'||attr(a,'Moneda')!=='MXN'||attr(a,'MetodoPago')!=='PUE'||attr(a,'FormaPago')!==expected.PaymentForm||attr(a,'LugarExpedicion')!==expected.ExpeditionPlace||attr(a,'Serie')!==row.serie||attr(a,'Folio')!==row.folio||attr(em,'Rfc')!==row.emisor_rfc||attr(em,'RegimenFiscal')!==expected.issuerRegime||attr(re,'Rfc')!==row.receptor_rfc||attr(re,'DomicilioFiscalReceptor')!==expected.Receiver.TaxZipCode||attr(re,'RegimenFiscalReceptor')!==expected.Receiver.FiscalRegime||attr(re,'UsoCFDI')!==expected.Receiver.CfdiUse||!/^\d+(?:\.\d+)?$/.test(attr(a,'Total'))||Math.round(Number(attr(a,'Total'))*100)!==Math.round(Number(row.total)*100))throw fault('CFDI_XML_MISMATCH',409);
 return uuid;
}

module.exports={fault,UUID,providerId,payload,client,xmlInfo};
