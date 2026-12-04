# Finanzas, login y responsive — 04 dic 2026

## Despliegue
1. Respaldar la base real de Samantha; ejecutar database/migrations/007_finanzas_movimientos.sql en esa base antes de desplegar main. Es aditiva, no altera expedientes ni presupuestos.
2. Desplegar Node en Hostinger. Mantener SITE_USER, SITE_PASSWORD, NODE_ENV=production y SSL_SESSION_FILE en ruta privada persistente escribible.
3. Validar en iPhone Safari/Chrome y escritorio: autofill de usuario y contraseña, teclado abierto/cerrado, formulario completo y scroll, login correcto e incorrecto, recordar activado/desactivado, cerrar y reabrir navegador, logout y reinicio.
4. Verificar Finanzas: registrar ingreso de prueba y egreso de prueba en base de pruebas; seleccionar cada mes por punto y selector, comparar totales, saldo anterior, saldo acumulado, categorías, filtros, paginación y anulación con motivo. Revisar en móvil y escritorio.

## Alcance y decisiones
- Movimientos de caja reales, no presupuestos ni devengos. No se importan automáticamente pagos históricos o gastos de tablas no verificadas. Registrar/conciliar saldos históricos por fecha real; saldo anterior es la suma acumulada del registro nuevo. No equivale a saldo bancario. Presupuestos recientes se mantienen separados (hasta 30 del resumen previo, 5 por página), no constituyen un módulo de cuentas por cobrar completo.
- Sesión recordada: cookie segura y persistente renovable por 30 días de inactividad, como PR anterior. La contraseña la administra el gestor del navegador/dispositivo; el sitio no puede garantizar el guardado ni prohibirlo. No se almacena en localStorage. Con recordar activo se utiliza envío nativo del formulario y redirección 303. Sin recordar se usa JSON y se solicita no autocompletar; las preferencias del navegador prevalecen.
- La interfaz compartida recibe ajustes responsive; no se cambia el funcionamiento de odontograma, imágenes ni expediente. No se afirma auditoría visual exhaustiva de todos los módulos.
- El backend conserva el modelo de autenticación compartida existente; las vistas por rol de la interfaz no constituyen autorización independiente por usuario. No abrir el portal a personal no autorizado; separar roles en servidor antes de usar cuentas individuales.
- Sintaxis JavaScript revisada mediante parseo; falta ejecutar pruebas de integración con MySQL y navegador real. No se desplegó ni se modificó producción.
