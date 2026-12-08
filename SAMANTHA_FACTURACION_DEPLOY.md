> **PAUSADO (2026-12-08).** API fiscal deshabilitada; no ejecutar migración ni configurar Facturama por ahora. Se conservan código y registros existentes. Reactivar mediante un nuevo PR.

# Facturación CFDI · Samantha Studio Lab

Adaptación de HospitalOS y Yerena: Administración → Facturación, acceso desde Finanzas y Asistente Listo, cuatro indicadores, búsqueda, datos fiscales, desglose, emisión, historial, XML/PDF y recuperación. Paleta lavanda/rosa y diseño adaptable.

## Alcance y fuente de datos
Los ingresos vigentes de `ssl_finance_movements` son la única fuente. Los presupuestos, egresos y planes de cobro no se convierten en facturas. El movimiento no almacena vínculo al paciente, forma de pago o liquidación del tratamiento; la persona autorizada debe verificar el comprobante, identificar al receptor (por ejemplo tutor), elegir forma de pago y confirmar que es un pago íntegro en una sola operación sin factura individual/global previa. No se deduce IVA ni se envían datos clínicos. No se verifica automáticamente la liquidación ni se vincula un paciente al ingreso. Alcance PUE MXN, un ingreso, un concepto; no parcialidades, PPD, complementos, descuentos, anticipos, cancelaciones, sustituciones, devoluciones, factura global ni conciliación de documentos externos.

## Configuración
1. Respaldar MySQL, confirmar existencia de `ssl_finance_movements` (migración 007), aplicar manualmente `database/migrations/010_facturacion_cfdi.sql`. No eliminar solicitudes. Usar una sola base emisora.
2. Contratar/configurar Facturama API Web con emisor, RFC, régimen, CP, CSD y serie propios de Samantha; no reutilizar cuentas de otras clínicas. Variables en backend/.env.example. Mantener CFDI_LIVE_ENABLED=false hasta validación de contador y proveedor. Nunca subir secretos.
3. Configurar CFDI_ACCESS_KEY con valor aleatorio de al menos 16 caracteres (recomendado 32 o más), distribuir solo al personal autorizado. Además de la sesión del sitio, el servidor exige la clave fiscal y limita intentos; el navegador la mantiene solo en memoria mientras está en Facturación. Los roles actuales son de interfaz; no constituyen RBAC de servidor. La auditoría identifica el acceso fiscal compartido, no a un usuario individual. No habilitar hasta establecer el procedimiento de autorización y privacidad.
4. Validar flujo en MySQL y con proveedor en ambiente controlado; el contrato de API se reutiliza de Yerena/HospitalOS, no se probó timbrado real. No introducir datos ficticios en emisión productiva. Verificar claves, clasificación y redondeos con contador. El XML se coteja por campos esenciales, no es verificación criptográfica independiente.
5. La reserva única y bloqueo del movimiento impiden duplicados internos y anulaciones posteriores. Si hay incertidumbre consultar el portal por serie/folio y recuperar por ID, nunca repetir emisión. Facturas externas/globales requieren conciliación manual. Solo se guardan archivos originales tras cotejo.
6. Validar móvil/escritorio, sesión, acceso fiscal, concurrencia, recuperación y rendimiento. No se ejecutó migración ni se activó timbrado en este PR.
