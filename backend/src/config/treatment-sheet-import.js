'use strict';

const canonical = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toLowerCase();

async function importTreatmentSheet(pool, source, database) {
    if (!source) return null;
    const { rows, tariff, target } = JSON.parse(source);
    if (!database || target !== database || !Array.isArray(rows) || !rows.length ||
        rows.length > 150 || !Number.isFinite(tariff) || tariff < 0 || tariff > 999999) {
        throw new Error('Destino o configuración de importación inválidos.');
    }
    const keys = new Set();
    const numbers = new Set();
    for (const row of rows) {
        const [order, name, category, margin] = Array.isArray(row) ? row : [];
        if (!Number.isSafeInteger(order) || order < 1 || order > 1000 || numbers.has(order) ||
            typeof name !== 'string' || !name.trim() || name.length > 150 ||
            typeof category !== 'string' || !category.trim() || category.length > 100 ||
            !Number.isFinite(margin) || margin < 0 || margin >= 100 || keys.has(canonical(name))) {
            throw new Error('Fila inválida o repetida en la hoja de importación.');
        }
        numbers.add(order);
        keys.add(canonical(name));
    }

    const conn = await pool.getConnection();
    let locked = false;
    try {
        const [lock] = await conn.query("SELECT GET_LOCK('ssl_import_treatment_catalog', 10) AS acquired");
        locked = Number(lock[0]?.acquired) === 1;
        if (!locked) throw new Error('No se pudo obtener el bloqueo del catálogo.');
        await conn.beginTransaction();
        const [live] = await conn.query('SELECT id_tratamiento, nombre, precio_venta FROM catalogo_tratamientos FOR UPDATE');
        let inserted = 0, matched = 0, ambiguous = 0;
        const byName = new Map();
        for (const item of live) {
            const key = canonical(item.nombre);
            byName.set(key, [...(byName.get(key) || []), item]);
        }
        for (const [order, name, category, margin] of rows) {
            const existing = byName.get(canonical(name)) || [];
            if (existing.length > 1) { ambiguous++; continue; }
            if (existing.length === 1) {
                const { id_tratamiento } = existing[0];
                // Preserve existing category, amount, duration, and activation.
                await conn.query(`UPDATE catalogo_tratamientos SET
                    orden_hoja = COALESCE(orden_hoja, ?),
                    margen_deseado = COALESCE(margen_deseado, ?),
                    tarifa_consultorio = CASE WHEN duracion_minutos IS NULL OR costo_calculado = 0
                      THEN COALESCE(tarifa_consultorio, ?) ELSE tarifa_consultorio END
                    WHERE id_tratamiento = ?`, [order, margin, tariff, id_tratamiento]);
                matched++;
            } else {
                await conn.query(`INSERT INTO catalogo_tratamientos
                    (nombre, categoria, duracion_minutos, sesiones_sugeridas, costo_calculado, precio_venta,
                     activo, orden_hoja, tarifa_consultorio, margen_deseado, precio_capturado)
                    VALUES (?, ?, NULL, 1, 0, 0, 1, ?, ?, ?, 0)`, [name, category, order, tariff, margin]);
                inserted++;
            }
        }
        await conn.commit();
        return { inserted, matched, ambiguous, sourceRows: rows.length };
    } catch (error) {
        await conn.rollback();
        throw error;
    } finally {
        try { if (locked) await conn.query("SELECT RELEASE_LOCK('ssl_import_treatment_catalog')"); }
        finally { conn.release(); }
    }
}

module.exports = { importTreatmentSheet };
