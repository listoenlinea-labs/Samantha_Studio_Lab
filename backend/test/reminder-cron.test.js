'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { runScheduledReminders } = require('../scripts/send-reminders');
const { schedulerMode } = require('../src/services/reminder-mode');

const cronEnv = {
    REMINDERS_MODE: 'cron', NODE_ENV: 'production', REMINDERS_ENABLED: 'true',
    SMTP_HOST: 'smtp.example.test', SMTP_USER: 'test', SMTP_PASSWORD: 'fake',
    SMTP_FROM: 'sender@example.test'
};

function testService(env) {
    let scheduled = 0, messages = 0, closed = 0;
    const keys = new Set();
    const pool = {
        async end() { closed++; },
        async query(sql, params) {
            if (sql.includes('FROM recordatorios_config')) {
                return [[{ dias_antes: '[]', horas_antes: '[1]', email_habilitado: true }]];
            }
            if (sql.includes('FROM citas')) {
                return [[{
                    idCita: 1, inicioLocal: '2026-12-19 11:00', nombrePaciente: 'Paciente ficticio',
                    correo: 'patient@example.test', consentimientoEmail: true
                },{
                    idCita: 2, inicioLocal: '2026-12-19 11:00', nombrePaciente: 'Sin permiso',
                    correo: 'no-consent@example.test', consentimientoEmail: false
                }]];
            }
            if (sql.startsWith('INSERT IGNORE')) {
                const key = JSON.stringify(params);
                if (keys.has(key)) return [{ affectedRows: 0 }];
                keys.add(key);
                return [{ affectedRows: 1, insertId: keys.size }];
            }
            if (sql.startsWith('UPDATE recordatorios_envios')) return [{ affectedRows: 1 }];
            throw new Error('Unexpected SQL');
        }
    };
    const module = { exports: {} };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/services/reminders.js'), 'utf8'), {
        require(name) {
            if (name === '../config/database') return pool;
            if (name === 'nodemailer') return { createTransport: () => ({
                async sendMail(msg) { assert.equal(msg.to, 'patient@example.test'); messages++; },
                close() {}
            }) };
            if (name === './reminder-mode') return { schedulerMode: () => schedulerMode(env) };
            if (name === './reminder-email-template') return {};
            throw new Error('Unexpected dependency: ' + name);
        },
        module, process: { env },
        setInterval() { scheduled++; return {}; },
        console: { log() {}, warn() {}, error() {} }
    });
    return { api: module.exports, pool, counts: () => ({ scheduled, messages, closed }) };
}

test('existing deployments keep interval; cron disables the server timer', () => {
    const legacy = { ...cronEnv };
    delete legacy.REMINDERS_MODE;
    assert.equal(schedulerMode(legacy), 'interval');
    const svc = testService(legacy);
    // Avoid doing any business operation during this startup-mode test.
    delete legacy.SMTP_HOST;
    svc.api.start();
    assert.equal(svc.counts().scheduled, 1);
    for (const mode of ['cron', 'typo']) {
        const svc = testService({ ...cronEnv, REMINDERS_MODE: mode });
        svc.api.start();
        assert.equal(svc.counts().scheduled, 0);
    }
});

test('cron only operates when explicitly selected and reminders are enabled in production', async () => {
    const load = () => { throw Error('Should not open dependencies'); };
    assert.equal(await runScheduledReminders({ env: {}, load, report() {} }), 1);
    assert.equal(await runScheduledReminders({ env: { REMINDERS_MODE: 'cron' }, load, report() {} }), 0);
});

test('cron runs one check, honors consent, and guards the same reminder across runs', async () => {
    const svc = testService(cronEnv);
    const now = new Date('2026-12-19T16:02:00Z');
    const options = {
        env: cronEnv, report() {},
        load: () => ({ pool: svc.pool, reminders: { runOnce: () => svc.api.runOnce(now) } })
    };
    assert.equal(await runScheduledReminders(options), 0);
    assert.equal(await runScheduledReminders(options), 0);
    assert.deepEqual(svc.counts(), { scheduled: 0, messages: 1, closed: 2 });
});

test('the CLI closes its pool on query failure and reports failed sends via exit status', async () => {
    let closes = 0;
    const pool = { async end() { closes++; } };
    const invoke = runOnce => runScheduledReminders({
        env: cronEnv, report() {}, load: () => ({ pool, reminders: { runOnce } })
    });
    await assert.rejects(invoke(async () => { throw Error('simulated query failure'); }), /query failure/);
    assert.equal(await invoke(async () => ({ sent: 0, failed: 1 })), 1);
    assert.equal(await invoke(async () => ({ skipped: 'not_configured' })), 1);
    assert.equal(closes, 3);
});
