require('dotenv').config();

const express = require('express');
const path = require('path');
const crypto = require('crypto');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const pool = require('./config/database');
const errorHandler = require('./middleware/error-handler');

const app = express();

// En Hostinger pueden existir uno o más proxies entre el navegador y Node.js.
// Solo confiar en X-Forwarded-For cuando el número de saltos se haya confirmado
// en la infraestructura; nunca confiar en todos los proxies sin validación.
const proxyHops = Number(process.env.TRUST_PROXY_HOPS || 0);
if (Number.isInteger(proxyHops) && proxyHops >= 1 && proxyHops <= 4) {
    app.set('trust proxy', proxyHops);
}
const siteAuth = require('./middleware/auth');
siteAuth.assertConfigured();
const allowedOrigins = (process.env.FRONTEND_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

// Antes de CORS y del parseo: incluso un fallo del proxy tiene referencia.
app.use('/api', (req,res,next)=>{
    req.requestId=crypto.randomBytes(6).toString('hex').toUpperCase();
    res.set('X-Request-ID',req.requestId);
    next();
});
app.use(helmet({
    referrerPolicy:{policy:'same-origin'},
    // Los medios clínicos llegan mediante fetch autenticado y se muestran en URLs
    // blob: privadas. No permitir iframes/medios externos ni contenido ejecutable.
    contentSecurityPolicy: {
        useDefaults: true,
        directives: {
            'img-src': ["'self'", 'data:', 'blob:'],
            'media-src': ["'self'", 'blob:'],
            'frame-src': ["'self'", 'blob:']
        }
    },
    // El frontend y la API usan puertos/dominios distintos; permite mostrar
    // las fotos servidas por el endpoint de pacientes.
    crossOriginResourcePolicy: { policy: 'cross-origin' }
}));
app.use(cors((req, callback) => {
    const origin = req.get('origin');
    const sameOrigin = origin && siteAuth.originAllowed(req,origin);
    callback(null, {
        origin(requestOrigin, done) {
            // Opaque origins must never receive Access-Control-Allow-Origin: null.
            // Same-origin requests still reach the authentication guard.
            if (requestOrigin === 'null') return done(null, false);
            if (!requestOrigin || sameOrigin || allowedOrigins.includes(requestOrigin)) {
                return done(null, true);
            }
            const error = new Error('Origen no permitido por CORS');
            error.code = 'ORIGIN_DENIED';
            return done(error);
        }
    });
}));
app.use(express.json({ limit: '1mb' }));
app.use(siteAuth.guard);
// Muestra cada solicitud atendida y su resultado en la consola.
app.use((req, res, next) => {
    const inicio = Date.now();

    res.on('finish', () => {
        const duracion = Date.now() - inicio;
        const estado = res.statusCode >= 400 ? 'ERROR' : 'OK';

        console.log(
            `[${estado}] ${req.method} ${req.path} → ${res.statusCode} (${duracion} ms)`
        );
    });

    next();
});
// El límite anterior (300/15 min) se aplicaba también a HTML, CSS, JS,
// imágenes y peticiones de API: al agotarse devolvía 429 para TODO el sitio.
// Proteger solo /api y dejar los recursos estáticos fuera del contador.
const configuredLimit = Number(process.env.API_RATE_LIMIT_MAX || 1200);
const apiLimit = Number.isSafeInteger(configuredLimit) && configuredLimit >= 100 && configuredLimit <= 10000
    ? configuredLimit : 1200;
app.use('/api', rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: apiLimit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res) => {
        if(siteAuth.nativeLogin(req))return siteAuth.loginRedirect(req,res,'limit');
        res.status(429).json({
            ok: false,
            mensaje: 'Se alcanzó el límite temporal de consultas a la API. Intenta nuevamente en unos minutos.',
            codigo: 'RATE_LIMIT',
            requestId: res.getHeader('X-Request-ID') || null
        });
    }
}));

app.get('/api/health', async (req, res, next) => {
    try {
        const [rows] = await pool.query('SELECT 1 AS database_ok');
        res.json({ ok: true, database: rows[0].database_ok === 1 });
    } catch (error) {
        next(error);
    }
});

const authRoutes = require('./routes/auth.routes');
const pacientesClinicosRoutes = require('./routes/pacientes-clinicos.routes');
const pacientesRoutes = require('./routes/pacientes.routes');
const odontogramasRoutes = require('./routes/odontogramas.routes');
const periodontogramasRoutes = require('./routes/periodontogramas.routes');
const archivosRoutes = require('./routes/archivos.routes');
const archivosClinicosRoutes = require('./routes/archivos-clinicos.routes');
const tratamientosRoutes = require('./routes/tratamientos.routes');
const clinicaRoutes = require('./routes/clinica.routes');
const asistenciasRoutes = require('./routes/asistencias.routes');
const busquedaRoutes = require('./routes/busqueda.routes');
const recetasRoutes = require('./routes/recetas.routes');
const recordatoriosRoutes = require('./routes/recordatorios.routes');
app.use('/api/clinica', clinicaRoutes);
app.use('/api/finanzas', require('./routes/finanzas.routes'));
app.use('/api/facturacion',(req,res)=>res.set('Cache-Control','no-store').status(404).json({ok:false,error:'CFDI_MODULE_DISABLED'}));
app.use('/api/reportes', require('./routes/reportes.routes'));
app.use('/api/clinica/asistencias', asistenciasRoutes);
app.use('/api/busqueda', busquedaRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/profile/photo', require('./routes/profile.routes'));
app.use('/api/pacientes', pacientesClinicosRoutes);
// Antes del router antiguo, que contiene stubs /:id/archivos con error 501.
app.use('/api/pacientes', archivosClinicosRoutes);
app.use('/api/pacientes', pacientesRoutes);
app.use('/api/odontogramas', odontogramasRoutes);
app.use('/api/periodontogramas', periodontogramasRoutes);
app.use('/api/archivos', archivosRoutes);
app.use('/api/tratamientos', tratamientosRoutes);
app.use('/api/recetas', recetasRoutes);
app.use('/api/recordatorios', recordatoriosRoutes);

// En producción la interfaz y la API comparten origen; no necesita CORS ni
// direcciones localhost configuradas en el navegador del visitante.
if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.resolve(__dirname, '../../docs')));
    app.get('/', (req, res) => {
        res.redirect('/login.html');
    });
}

app.use(errorHandler);

module.exports = app;
