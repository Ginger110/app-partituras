// Recibe un único archivo PDF en el campo "archivo" (multipart/form-data), en memoria.
// Límite: MAX_PDF_MB (10 MB por defecto). El contenido se valida además en el controlador.
const multer = require('multer');
const { ApiError } = require('../utils/errores');

const MAX_MB = Number(process.env.MAX_PDF_MB || 10);

const subida = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_MB * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    const esPdf = file.mimetype === 'application/pdf' || /\.pdf$/i.test(file.originalname || '');
    cb(esPdf ? null : new ApiError(400, 'ARCHIVO_INVALIDO', 'Solo se aceptan archivos PDF.'), esPdf);
  },
}).single('archivo');

// Traduce los errores de multer al formato de errores de la API
function subidaPdf(req, res, next) {
  subida(req, res, (err) => {
    if (!err) return next();
    if (err instanceof ApiError) return next(err);
    if (err.code === 'LIMIT_FILE_SIZE') return next(new ApiError(413, 'ARCHIVO_MUY_GRANDE', `El PDF no puede superar los ${MAX_MB} MB.`));
    if (err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT') {
      return next(new ApiError(400, 'ARCHIVO_INVALIDO', 'Envía un solo archivo en el campo "archivo".'));
    }
    return next(new ApiError(400, 'ARCHIVO_INVALIDO', 'No se pudo leer el archivo enviado.'));
  });
}

module.exports = { subidaPdf, MAX_MB };
