const { getDB } = require('../config/db');
const { getPool } = require('../config/mysql');
const almacenamiento = require('../config/almacenamiento');

// Mide si una base responde y cuánto tarda, sin exponer detalles internos al cliente
async function probar(fn) {
  const t0 = Date.now();
  try {
    await fn();
    return { ok: true, ms: Date.now() - t0 };
  } catch (e) {
    console.error('[health]', e.code || '', e.message);
    return { ok: false, ms: Date.now() - t0 };
  }
}

// GET /api/health  → 200 si ambas bases responden, 503 si alguna falla.
// También informa el estado del bucket de archivos (si falla, la app sigue funcionando sin PDF propios).
async function estado(req, res) {
  const [mongodb, tidb, bucket] = await Promise.all([
    probar(() => getDB().command({ ping: 1 })),
    probar(() => getPool().query('SELECT 1')),
    almacenamiento.configurado() ? probar(() => almacenamiento.probar()) : Promise.resolve({ ok: false, configurado: false }),
  ]);
  const ok = mongodb.ok && tidb.ok;
  res.status(ok ? 200 : 503).json({
    estado: ok ? 'ok' : 'degradado',
    bases: { mongodb, tidb },
    almacenamiento: { proveedor: 'Backblaze B2 (API S3)', ...bucket },
    fecha: new Date().toISOString(),
  });
}

module.exports = { estado };
