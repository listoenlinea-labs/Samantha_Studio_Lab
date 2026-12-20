'use strict';

const path = require('node:path');
const { schedulerMode } = require('../src/services/reminder-mode');

// Credentials already loaded by Hostinger's --env-file take precedence over .env.
async function runScheduledReminders({ env = process.env, load, report = console.log } = {}) {
    if (schedulerMode(env) !== 'cron') {
        report('[recordatorios cron] Configura REMINDERS_MODE=cron antes de ejecutar este comando.');
        return 1;
    }
    if (env.NODE_ENV !== 'production' || env.REMINDERS_ENABLED !== 'true') {
        report('[recordatorios cron] Omitido: envíos desactivados.');
        return 0;
    }

    const { pool, reminders } = load
        ? load()
        : { pool: require('../src/config/database'), reminders: require('../src/services/reminders') };
    try {
        const result = await reminders.runOnce();
        if (result.skipped === 'not_configured') {
            report('[recordatorios cron] Falta la configuración de recordatorios en la clínica.');
            return 1;
        }
        if (result.skipped) {
            report('[recordatorios cron] Ejecución omitida.');
            return 0;
        }
        const { sent, failed } = result;
        // Do not log names, appointment details or email addresses.
        report(`[recordatorios cron] Enviados: ${sent}; fallidos: ${failed}.`);
        return failed > 0 ? 1 : 0;
    } finally {
        await pool.end();
    }
}

if (require.main === module) {
    require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
    runScheduledReminders().then(code => {
        process.exitCode = code;
    }).catch(() => {
        console.error('[recordatorios cron] No se pudo completar la ejecución. Revisa la conexión y configuración.');
        process.exitCode = 1;
    });
}

module.exports = { runScheduledReminders };
