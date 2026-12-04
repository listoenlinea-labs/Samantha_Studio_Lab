# Pacientes ficticios para pruebas aisladas

`006_pacientes_ficticios.sql` agrega ocho pacientes inventados con nombres realistas, citas, historias, tareas y presupuestos. No crea usuarios ni contraseñas. Usa correos reservados `@ejemplo.invalid`.

1. Prepara una instancia MySQL exclusiva de pruebas con el esquema vigente, sin datos clínicos reales.
2. Confirma el nombre de la base seleccionada y ejecuta `006_pacientes_ficticios.sql` únicamente allí.
3. Con el envío de recordatorios deshabilitado, valida Inicio, Agenda, Pacientes, Jornada clínica, Seguimientos y Finanzas.

No ejecutes esta carga en la base activa del consultorio ni borres o renombres registros allí mediante este script. Si ya hay casos de prueba en una base activa, confirma su origen y dependencias antes de planear su retiro.
