# Recordatorios por cron en Samantha Studio Lab

Por defecto (`REMINDERS_MODE=interval` o variable ausente), el servidor conserva su temporizador actual.
En `REMINDERS_MODE=cron` el servidor no arranca ese temporizador y el script ejecuta una sola pasada de la lógica existente, con el mismo consentimiento, configuración de canales y control de duplicados de la base. No hay migración adicional: la API debe haber creado el esquema habitual.

## Hostinger

1. Despliega el código y verifica el arranque normal de la API. Conserva los valores actuales durante el despliegue inicial.
2. Prueba primero en una instalación con una base separada, una cita ficticia y un buzón de pruebas bajo tu control. Confirma que una segunda ejecución no reenvíe el mismo aviso.
3. Configura `REMINDERS_MODE=cron` en el entorno del sitio y reinicia o vuelve a desplegar **antes** de habilitar el cron en ese entorno. Para enviar se requieren `NODE_ENV=production`, `REMINDERS_ENABLED=true` y un proveedor configurado. No publiques los secretos ni los copies al comando.
4. En hPanel, abre el sitio Node.js → **Avanzado → Cron Jobs**. Usa `*/5 * * * *` (cada cinco minutos). Conserva el comando de Node.js prellenado y usa un archivo privado de entorno. Ejemplo si la raíz de despliegue es `backend`:

   ```sh
   /opt/alt/alt-nodejs22/root/bin/node --env-file=/home/USUARIO/domains/DOMINIO/hbuilds/config/.env /home/USUARIO/domains/DOMINIO/hbuilds/current/nodejs/scripts/send-reminders.js
   ```

   Sustituye usuario y dominio por los valores de hPanel y confirma la ruta del archivo desplegado. Si se despliega desde la raíz del repositorio conservando la carpeta `backend`, la ruta del script termina en `/nodejs/backend/scripts/send-reminders.js`. Usa el ejecutable de la versión instalada (Node.js 22 en el ejemplo). Hostinger no hereda automáticamente las variables del sitio.
5. Revisa la salida en hPanel: el proceso solo informa cantidades y si falló. Comprueba que llegó el recordatorio de prueba y que no se duplicó. El cron del servidor usa UTC, pero la lógica de las citas conserva la hora de Ciudad de México. No cambies a datos reales hasta validar el flujo.

Si necesitas volver al temporizador, deshabilita primero el cron, cambia el entorno a `REMINDERS_MODE=interval` y reinicia la API. No actives los dos en paralelo.

[Guía de cron para Node.js en Hostinger](https://www.hostinger.com/support/how-to-run-cron-jobs-for-node-js-websites-at-hostinger/)
