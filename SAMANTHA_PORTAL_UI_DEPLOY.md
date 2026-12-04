# Portal y experiencia Samantha — 4 diciembre 2026

GitHub Pages redirige al dominio de Hostinger utilizado anteriormente: https://consultorio-dentista.listoenlinea.host. Confirmar que siga asignado a este repositorio y que el último despliegue esté activo. No se conecta una cookie clínica desde GitHub Pages ni se habilita CORS abierto. URL centralizada en docs/assets/js/api-config.js. No se cambian credenciales, tablas ni datos.

## Despliegue
1. Fusionar PR y desplegar main en la aplicación Node de Hostinger, raíz /, entrada index.js; conservar NODE_ENV=production, SITE_USER, SITE_PASSWORD y variables MySQL.
2. Verificar HTTPS: /login.html, acceso sin sesión a /api/clinica/resumen (401) y /index.html (redirige a login).
3. Iniciar sesión, comprobar /api/health (ok y database true), dashboard y cierre de sesión desde menú móvil y escritorio. Volver atrás y confirmar que no se muestran datos.
4. Si no responde, revisar estado de Node, dominio, logs y MySQL en hPanel. No quitar controles de autenticación.
5. Actualizar GitHub Pages y verificar que los enlaces antiguos redirigen al portal, sin solicitar credenciales en github.io.

## UI
Lavanda, dorado y rosa; iconos y categorías, burbujas discretas y respeto de movimiento reducido. El tablero sigue visible si falla el resumen: no se inventan ceros ni datos clínicos. El cierre de sesión usa POST /api/auth/logout y no simula una sesión. No requiere migración. La comprobación visual y del servidor real queda pendiente del despliegue.
