const clinicalSchemaStatements = require('./clinical-schema');

const crearTablaPacienteFotos = `
    CREATE TABLE IF NOT EXISTS paciente_fotos (
        id_foto BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        id_paciente INT UNSIGNED NOT NULL,
        nombre_original VARCHAR(255) NOT NULL,
        mime_type VARCHAR(100) NOT NULL,
        tamano_bytes INT UNSIGNED NOT NULL,
        contenido MEDIUMBLOB NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id_foto),
        UNIQUE KEY uq_paciente_fotos_paciente (id_paciente),
        CONSTRAINT fk_paciente_fotos_paciente
            FOREIGN KEY (id_paciente)
            REFERENCES pacientes (id_paciente)
            ON UPDATE CASCADE
            ON DELETE CASCADE
    ) ENGINE=InnoDB
      DEFAULT CHARACTER SET utf8mb4
      COLLATE utf8mb4_unicode_ci
`;

async function existeTablaPacienteFotos(pool) {
    const [tablas] = await pool.query(
        `
            SELECT COUNT(*) AS existe
            FROM information_schema.tables
            WHERE table_schema = DATABASE()
              AND table_name = 'paciente_fotos'
        `
    );

    return Number(tablas[0]?.existe) === 1;
}

async function asegurarColumna(pool, tabla, columna, definicion) {
    const [rows] = await pool.query(
        `SELECT COUNT(*) AS existe
         FROM information_schema.columns
         WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?`,
        [tabla, columna]
    );
    if (Number(rows[0]?.existe) === 0) {
        await pool.query(`ALTER TABLE \`${tabla}\` ADD COLUMN \`${columna}\` ${definicion}`);
    }
}

async function asegurarCompatibilidadCatalogoAnterior(pool) {
    const [columns] = await pool.query(
        `SELECT COLUMN_TYPE AS columnType, IS_NULLABLE AS isNullable, COLUMN_DEFAULT AS columnDefault
         FROM information_schema.columns
         WHERE table_schema = DATABASE()
           AND table_name = 'odontograma_hallazgos'
           AND column_name = 'id_hallazgo_catalogo'`
    );
    const legacyColumn = columns[0];
    if (!legacyColumn || (legacyColumn.isNullable === 'YES' && legacyColumn.columnDefault === null)) return;

    // La columna antigua sigue apuntando a su catálogo original. Los nuevos
    // hallazgos usan id_catalogo_hallazgo y dejan esta referencia en NULL.
    // La FK anterior y todos los valores históricos se conservan.
    if (!/^(?:tinyint|smallint|mediumint|int|bigint)(?:\(\d+\))?(?: unsigned)?$/i.test(legacyColumn.columnType)) {
        throw new Error('El tipo de id_hallazgo_catalogo no permite una migración automática segura.');
    }
    await pool.query(
        `ALTER TABLE odontograma_hallazgos MODIFY COLUMN id_hallazgo_catalogo ${legacyColumn.columnType} NULL DEFAULT NULL`
    );
}

async function asegurarEsquema(pool) {
    if (!(await existeTablaPacienteFotos(pool))) {
        await pool.query(crearTablaPacienteFotos);

        if (!(await existeTablaPacienteFotos(pool))) {
            throw new Error('No se pudo verificar la tabla paciente_fotos.');
        }
    }

    for (const statement of clinicalSchemaStatements.filter((item) => typeof item === 'string')) {
        await pool.query(statement);
    }

    // Las recetas usan una fila por documento: contenido y PDF se guardan juntos.
    await pool.query(`CREATE TABLE IF NOT EXISTS recetas_clinicas (
        id_receta BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        id_paciente INT UNSIGNED NOT NULL,
        folio VARCHAR(45) NOT NULL UNIQUE,
        titulo VARCHAR(120) NOT NULL,
        texto TEXT NOT NULL,
        profesional VARCHAR(160) NULL,
        cedula VARCHAR(60) NULL,
        pdf_documento MEDIUMBLOB NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_recetas_paciente (id_paciente, id_receta),
        CONSTRAINT fk_recetas_paciente FOREIGN KEY (id_paciente) REFERENCES pacientes(id_paciente) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    await asegurarColumna(pool,'recetas_clinicas','diagnostico','VARCHAR(150) NULL');
    await asegurarColumna(pool,'recetas_clinicas','formato_json','MEDIUMTEXT NULL');
    await asegurarColumna(pool,'recetas_clinicas','fecha_receta','DATE NULL');
    await asegurarColumna(pool,'recetas_clinicas','paciente_nombre','VARCHAR(255) NULL');
    await asegurarColumna(pool,'recetas_clinicas','version','INT UNSIGNED NOT NULL DEFAULT 1');
    await pool.query(`CREATE TABLE IF NOT EXISTS recetas_firmas (cedula VARCHAR(60) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY, profesional VARCHAR(160) NOT NULL, trazos MEDIUMTEXT NOT NULL, clave_hash VARCHAR(170) NOT NULL, version CHAR(64) NOT NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    await asegurarColumna(pool,'recetas_clinicas','firma_cedula','VARCHAR(60) NULL');
    await asegurarColumna(pool,'recetas_clinicas','firma_version','CHAR(64) NULL');

    // Los archivos se guardan ligados al paciente sin alterar su PK existente.
    const [pacienteKey] = await pool.query(
        "SELECT COLUMN_TYPE AS tipo FROM information_schema.COLUMNS " +
        "WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='pacientes' AND COLUMN_NAME='id_paciente' LIMIT 1"
    );
    const pacienteKeyType = String(pacienteKey[0]?.tipo || '').toUpperCase().trim();
    if (!/^(?:TINYINT|SMALLINT|MEDIUMINT|INT|INTEGER|BIGINT)(?:\([0-9]+\))?(?: UNSIGNED)?$/.test(pacienteKeyType)) {
        throw new Error('No se pudo validar pacientes.id_paciente para archivos clínicos.');
    }
    await pool.query(`CREATE TABLE IF NOT EXISTS archivos_clinicos_ssl (
        id_archivo BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        id_paciente ${pacienteKeyType} NOT NULL,
        categoria ENUM('PDF','RADIOGRAFIA') NOT NULL,
        nombre_original VARCHAR(180) NOT NULL,
        descripcion VARCHAR(500) NULL,
        tipo_mime VARCHAR(80) NOT NULL,
        bytes INT UNSIGNED NOT NULL,
        contenido MEDIUMBLOB NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_archivos_ssl_paciente (id_paciente, categoria, id_archivo),
        CONSTRAINT fk_archivos_ssl_paciente FOREIGN KEY (id_paciente)
            REFERENCES pacientes (id_paciente) ON DELETE CASCADE ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    // Recordatorios: configuración clínica y bitácora idempotente por cita/canal/ventana.
    await pool.query(`CREATE TABLE IF NOT EXISTS recordatorios_config (
        id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
        nombre_consultorio VARCHAR(120) NOT NULL DEFAULT 'Samantha Studio Lab',
        direccion_consultorio VARCHAR(300) NULL,
        dias_antes VARCHAR(80) NOT NULL DEFAULT '[1,3]',
        horas_antes VARCHAR(80) NOT NULL DEFAULT '[1,3]',
        hora_envio TINYINT UNSIGNED NOT NULL DEFAULT 9,
        email_habilitado TINYINT(1) NOT NULL DEFAULT 0,
        whatsapp_habilitado TINYINT(1) NOT NULL DEFAULT 0,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    for (const [column, definition] of [['plantilla_correo','TEXT NULL'],['whatsapp_contacto','VARCHAR(12) NULL'],['url_ubicacion','VARCHAR(2048) NULL']]) {
        await asegurarColumna(pool,'recordatorios_config',column,definition);
    }
    await pool.query("INSERT IGNORE INTO recordatorios_config (id) VALUES (1)");
    // 'citas' puede ser una tabla antigua cuyo id_cita es INT en vez de BIGINT.
    // MySQL exige que la FK coincida en tipo, tamaño y signo con la columna padre.
    // Leer el tipo real evita ALTER/DROP sobre las citas existentes de producción.
    const [citaColumns] = await pool.query(
        `SELECT COLUMN_TYPE AS tipo
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'citas' AND COLUMN_NAME = 'id_cita'
         LIMIT 1`
    );
    const citaIdType = String(citaColumns[0]?.tipo || '').trim().toUpperCase();
    if (!/^(?:TINYINT|SMALLINT|MEDIUMINT|INT|INTEGER|BIGINT)(?:\([0-9]+\))?(?: UNSIGNED)?$/.test(citaIdType)) {
        throw new Error('No se pudo validar el tipo de citas.id_cita para crear recordatorios_envios.');
    }
    await pool.query(`CREATE TABLE IF NOT EXISTS recordatorios_envios (
        id_envio BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        id_cita ${citaIdType} NOT NULL,
        canal ENUM('EMAIL','WHATSAPP') NOT NULL,
        ventana VARCHAR(8) NOT NULL,
        cita_inicio DATETIME NOT NULL,
        estado ENUM('ENVIANDO','ENVIADO','FALLIDO') NOT NULL DEFAULT 'ENVIANDO',
        detalle_error VARCHAR(240) NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_recordatorio_unico (id_cita, canal, ventana, cita_inicio),
        INDEX idx_recordatorios_estado_fecha (estado, created_at),
        CONSTRAINT fk_recordatorio_cita FOREIGN KEY (id_cita) REFERENCES citas(id_cita) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    const columns = [
        ['catalogo_hallazgos', 'clasificacion', "VARCHAR(20) NOT NULL DEFAULT 'MALO'"],
        ['catalogo_hallazgos', 'activo', 'TINYINT(1) NOT NULL DEFAULT 1'],
        ['catalogo_hallazgos', 'icono', "VARCHAR(40) NOT NULL DEFAULT 'punto'"],
        ['catalogo_hallazgos', 'variantes', "VARCHAR(80) NOT NULL DEFAULT 'MALO'"],
        ['catalogo_hallazgos', 'orden', 'SMALLINT UNSIGNED NOT NULL DEFAULT 0'],
        ['catalogo_hallazgos', 'requiere_superficie', 'TINYINT(1) NOT NULL DEFAULT 0'],
        ['odontogramas', 'fase', "VARCHAR(20) NOT NULL DEFAULT 'INICIAL'"],
        ['odontogramas', 'tipo_denticion', "VARCHAR(20) NOT NULL DEFAULT 'ADULTO'"],
        ['odontogramas', 'nomenclatura', "VARCHAR(20) NOT NULL DEFAULT 'FDI'"],
        ['odontogramas', 'observaciones', 'TEXT NULL'],
        ['odontogramas', 'estado', "VARCHAR(20) NOT NULL DEFAULT 'BORRADOR'"],
        ['odontogramas', 'created_at', 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP'],
        ['odontogramas', 'finalizado_at', 'DATETIME NULL'],
        // Algunas instalaciones ya tenían odontograma_hallazgos con el esquema
        // anterior. CREATE TABLE IF NOT EXISTS no agrega columnas a esas tablas.
        // Se mantiene nullable para no inventar un diagnóstico en registros legados.
        ['odontograma_hallazgos', 'id_catalogo_hallazgo', 'INT UNSIGNED NULL'],
        ['odontograma_hallazgos', 'pieza', 'VARCHAR(4) NULL'],
        ['odontograma_hallazgos', 'superficie', 'VARCHAR(30) NULL'],
        ['odontograma_hallazgos', 'estado_visual', "VARCHAR(20) NOT NULL DEFAULT 'MALO'"],
        ['odontograma_hallazgos', 'variante', 'VARCHAR(40) NULL'],
        ['odontograma_hallazgos', 'datos_json', 'JSON NULL'],
        ['odontograma_hallazgos', 'observaciones', 'TEXT NULL'],
        ['odontograma_hallazgos', 'created_at', 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP'],
        ['pacientes', 'adicional', 'VARCHAR(255) NULL'],
        ['pacientes', 'grupo', 'VARCHAR(100) NULL'],
        ['pacientes', 'linea_negocio', 'VARCHAR(100) NULL'],
        ['pacientes', 'domicilio', 'VARCHAR(255) NULL'],
        ['pacientes', 'ocupacion', 'VARCHAR(160) NULL'],
        ['pacientes', 'tutor_responsable', 'VARCHAR(160) NULL'],
        ['pacientes', 'contacto_emergencia', 'VARCHAR(160) NULL'],
        ['pacientes', 'telefono_emergencia', 'VARCHAR(35) NULL'],
        ['pacientes', 'observaciones_filiacion', 'TEXT NULL'],
        ['pacientes', 'recordatorio_correo_consentido', 'TINYINT(1) NOT NULL DEFAULT 0'],
        ['pacientes', 'recordatorio_whatsapp_consentido', 'TINYINT(1) NOT NULL DEFAULT 0'],
        ['citas', 'doctor', 'VARCHAR(160) NULL'],
        ['citas', 'motivo', "VARCHAR(255) NOT NULL DEFAULT 'Consulta'"],
        ['citas', 'comentario', 'TEXT NULL'],
        ['citas', 'fin_at', 'DATETIME NULL'],
        ['citas', 'created_at', 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP'],
        ['presupuestos', 'concepto', "VARCHAR(255) NOT NULL DEFAULT 'Tratamiento dental'"],
        ['presupuestos', 'observaciones', 'TEXT NULL'],
        ['presupuestos', 'created_at', 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP'],
        ['tareas_paciente', 'nombre', "VARCHAR(180) NOT NULL DEFAULT 'Seguimiento'"],
        ['tareas_paciente', 'descripcion', 'TEXT NULL'],
        ['tareas_paciente', 'responsable', 'VARCHAR(160) NULL'],
        ['tareas_paciente', 'tipo', "VARCHAR(20) NOT NULL DEFAULT 'MANUAL'"],
        ['tareas_paciente', 'fecha_envio', 'DATETIME NULL'],
        ['tareas_paciente', 'plantilla', 'VARCHAR(180) NULL'],
        ['tareas_paciente', 'created_at', 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP']
    ];
    for (const [table, column, definition] of columns) {
        await asegurarColumna(pool, table, column, definition);
    }

    await pool.query(`CREATE TABLE IF NOT EXISTS ssl_profile_photo (
    id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
    foto MEDIUMBLOB NOT NULL,
    mime VARCHAR(20) NOT NULL DEFAULT 'image/jpeg',
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    // Migración 007: crear caja si aún no se ha instalado, sin alterar movimientos existentes.
    await pool.query(`CREATE TABLE IF NOT EXISTS ssl_finance_movements (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 request_key CHAR(36) NOT NULL UNIQUE,
 kind ENUM('INGRESO','EGRESO') NOT NULL,
 movement_date DATE NOT NULL,
 category VARCHAR(100) NOT NULL,
 concept VARCHAR(250) NOT NULL,
 amount DECIMAL(12,2) NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 voided_at TIMESTAMP NULL DEFAULT NULL,
 void_reason VARCHAR(250) NULL,
 INDEX idx_fin_date (movement_date, voided_at),
 CHECK (amount > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    // Campos de la hoja de precios; NULL conserva los catálogos anteriores.
    for (const [column, definition] of Object.entries({
        orden_hoja: 'SMALLINT UNSIGNED NULL',
        costo_materiales: 'DECIMAL(10,2) NULL',
        tarifa_consultorio: 'DECIMAL(14,8) NULL',
        margen_deseado: 'DECIMAL(7,4) NULL',
        precio_capturado: 'TINYINT UNSIGNED NULL'
    })) {
        await asegurarColumna(pool, 'catalogo_tratamientos', column, definition);
    }
    await asegurarColumna(pool, 'citas', 'silla', "ENUM('A','B','C') NULL DEFAULT NULL");
    // Recuperar exclusivamente el formato estructurado que ya escribía el formulario anterior.
    // No inferir silla a partir del doctor, motivo ni otras notas.
    await pool.query(`UPDATE citas SET silla=CASE
        WHEN comentario LIKE CONCAT('Tipo de cita: Camitas',CHAR(10),'Silla: A') OR comentario LIKE CONCAT('Tipo de cita: Camitas',CHAR(10),'Silla: A',CHAR(10),'Complejidad / nota roja: %') THEN 'A'
        WHEN comentario LIKE CONCAT('Tipo de cita: Atención general',CHAR(10),'Silla: B') OR comentario LIKE CONCAT('Tipo de cita: Atención general',CHAR(10),'Silla: B',CHAR(10),'Complejidad / nota roja: %') THEN 'B'
        WHEN comentario LIKE CONCAT('Tipo de cita: Atención general',CHAR(10),'Silla: C') OR comentario LIKE CONCAT('Tipo de cita: Atención general',CHAR(10),'Silla: C',CHAR(10),'Complejidad / nota roja: %') THEN 'C'
        ELSE NULL END
        WHERE silla IS NULL AND comentario LIKE 'Tipo de cita: %'`);
    await pool.query("CREATE TABLE IF NOT EXISTS ssl_agenda_lock (id TINYINT UNSIGNED PRIMARY KEY) ENGINE=InnoDB");
    await pool.query("INSERT IGNORE INTO ssl_agenda_lock (id) VALUES (1)");
    await asegurarCompatibilidadCatalogoAnterior(pool);

    for (const statement of clinicalSchemaStatements.filter((item) => typeof item !== 'string')) {
        await pool.query(statement.sql, statement.values);
    }

    await pool.query(
        `UPDATE odontograma_hallazgos h
         INNER JOIN catalogo_hallazgos c
            ON c.id_catalogo_hallazgo = h.id_catalogo_hallazgo
         SET h.estado_visual = c.clasificacion
         WHERE h.variante IS NULL`
    );
}

module.exports = asegurarEsquema;
