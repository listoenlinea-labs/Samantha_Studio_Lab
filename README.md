# Samantha Studio Lab

Plataforma integral para la gestión y experiencia digital de Samantha Studio Lab.

## Proyecto

Desarrollado por Listo en Línea.

## Estado

En desarrollo

## Conexión y prueba funcional

- Node sirve `docs/` en Hostinger y usa el pool MySQL configurado con las variables `DB_*` de `backend/.env.example`.
- Una sesión autorizada puede consultar `GET /api/health` para verificar `SELECT 1` sin leer expedientes. Esto no valida las tablas ni sus migraciones. Verifica `GET /api/clinica/resumen` y los módulos contra una base aislada; si aparece una referencia en pantalla, úsala para localizar el fallo en el log.
- Para usar Finanzas debe estar aplicada `database/migrations/007_finanzas_movimientos.sql`. Que el panel Inicio funcione no confirma que Finanzas esté habilitado.
- Los datos sintéticos no forman parte del frontend. Consulta [las instrucciones de carga para pruebas](database/seeds/README.md).
- Inventario y administración de usuarios/permisos siguen pendientes de integración. Los estudios de Rayos X se manejan en Multimedia, dentro del expediente.
