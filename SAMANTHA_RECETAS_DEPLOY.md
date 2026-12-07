# Recetas de Samantha — editor y formato propios

- Recetas PDF abre el historial general, con búsqueda, paginación (5 escritorio / 3 móvil), selector de paciente, editor y vista previa. El expediente comparte el mismo módulo, filtrado al paciente.
- Ver receta e Imprimir abren el PDF privado persistido; Editar abre un modal centrado; papelera roja suave solicita confirmación.
- El servidor toma fecha de America/Mexico_City y calcula la edad desde fecha_nacimiento. Los campos no se pueden cambiar en la interfaz; el nombre y folio se conservan en edición. Si falta fecha de nacimiento, completar la ficha antes de guardar.
- Se mantienen diagnóstico, texto enriquecido, nombre del profesional y cédula. El documento A5 horizontal lavanda es una propuesta propia, sin inventar datos profesionales, dirección, sellos o firma.
- La vista HTML se actualiza al escribir; Actualizar PDF abre la salida real del servidor sin guardar. Guardar regenera el PDF, actualiza la misma fila al editar y descarga el documento. El control de versión evita sobrescribir una edición concurrente.
- Las recetas previas conservan texto plano en MySQL y pueden editarse con ese contenido; su PDF anterior no cambia hasta guardar. El nombre histórico no estaba almacenado como campo separado: para recetas anteriores se usa el nombre del expediente actual al editar. Las nuevas guardan un nombre congelado.
- La migración de arranque agrega columnas nullable a recetas_clinicas, además de version. Requiere permisos ALTER de MySQL, como las migraciones existentes.
- Validar en Hostinger: creación, edición, colores, listas, PDF multipágina, móvil, receta anterior, cumpleaños, expediente sin nacimiento, cancelación preserva borrador y bloqueo por edición concurrente.
