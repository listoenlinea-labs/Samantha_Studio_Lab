'use strict';

// Preserve the existing scheduler on deployments that haven't opted in to cron.
function schedulerMode(env = process.env) {
    const value = env.REMINDERS_MODE;
    return value === undefined || value === '' ? 'interval' : value;
}

module.exports = { schedulerMode };
