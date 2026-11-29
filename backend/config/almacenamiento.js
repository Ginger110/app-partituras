// Almacenamiento de archivos (PDF de partituras) en un bucket compatible con S3.
// Proveedor actual: Backblaze B2. Como se usa la API estándar de S3, cambiar a AWS S3,
// Cloudflare R2 u otro solo requiere cambiar las variables de entorno S3_*.
// El bucket es privado: los archivos se descargan con enlaces firmados que vencen.
const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, ListObjectsV2Command } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const { ApiError } = require('../utils/errores');

const VARIABLES = ['S3_ENDPOINT', 'S3_REGION', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'];
const MINUTOS_ENLACE = 5;

let cliente = null;

const configurado = () => VARIABLES.every((k) => process.env[k]);

function getCliente() {
  if (!configurado()) {
    throw new ApiError(503, 'ALMACENAMIENTO_NO_CONFIGURADO', 'El almacenamiento de archivos no está disponible en este momento.');
  }
  if (!cliente) {
    cliente = new S3Client({
      endpoint: process.env.S3_ENDPOINT,
      region: process.env.S3_REGION,
      credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY },
      forcePathStyle: true,
      // B2 no soporta los checksums CRC32 que el SDK agrega por defecto desde 2025
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
  }
  return cliente;
}

const bucket = () => process.env.S3_BUCKET;

// Sube un archivo (Buffer) con la clave indicada
async function subir(clave, contenido, tipo) {
  await getCliente().send(new PutObjectCommand({ Bucket: bucket(), Key: clave, Body: contenido, ContentType: tipo }));
}

// Content-Disposition seguro: nombre ASCII de respaldo + nombre original codificado (RFC 6266)
function disposicion(nombre) {
  const original = String(nombre || 'partitura.pdf').replace(/[\r\n"\\]/g, '');
  const ascii = original.normalize('NFD').replace(/[^\x20-\x7E]/g, '').replace(/\s+/g, ' ').trim() || 'partitura.pdf';
  return `inline; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(original)}`;
}

// Enlace temporal de descarga (GET firmado). nombre = nombre con que se guardará el archivo
async function enlaceDescarga(clave, nombre) {
  const comando = new GetObjectCommand({
    Bucket: bucket(),
    Key: clave,
    ResponseContentType: 'application/pdf',
    ResponseContentDisposition: disposicion(nombre),
  });
  const url = await getSignedUrl(getCliente(), comando, { expiresIn: MINUTOS_ENLACE * 60 });
  return { url, expira_en: new Date(Date.now() + MINUTOS_ENLACE * 60 * 1000).toISOString() };
}

async function eliminar(clave) {
  if (!clave) return;
  await getCliente().send(new DeleteObjectCommand({ Bucket: bucket(), Key: clave }));
}

// Borra varios archivos sin interrumpir la operación principal si alguno falla (se registra en el log)
async function eliminarSinFallar(claves) {
  if (!configurado()) return;
  for (const clave of claves.filter(Boolean)) {
    try {
      await eliminar(clave);
    } catch (e) {
      console.error('[almacenamiento] no se pudo borrar', clave, e.name || '', e.message);
    }
  }
}

// Para /health: lista como máximo un objeto del bucket
async function probar() {
  await getCliente().send(new ListObjectsV2Command({ Bucket: bucket(), MaxKeys: 1 }));
}

module.exports = { configurado, subir, enlaceDescarga, eliminar, eliminarSinFallar, probar, MINUTOS_ENLACE };
