const router = require('express').Router();
const ctrl = require('../controllers/partituraCtrl');
const { conUsuarioAutenticado } = require('../middlewares/authMiddleware');
const { subidaPdf } = require('../middlewares/subidaPdf');

// Lectura: pública. Escritura: requiere JWT.
// Las rutas fijas (/facetas) van antes de las parametrizadas (/:id)
router.get('/facetas', ctrl.facetas);
router.get('/', ctrl.listar);
router.get('/:id', ctrl.obtener);
router.get('/:id/ratings', ctrl.listarRatings);

router.post('/', conUsuarioAutenticado, ctrl.crear);
router.put('/:id/precio', conUsuarioAutenticado, ctrl.actualizarPrecio);
router.delete('/:id', conUsuarioAutenticado, ctrl.eliminar);
router.post('/:id/ratings', conUsuarioAutenticado, ctrl.calificar);

// PDF de la partitura en el bucket (Backblaze B2, API S3). La sesión se valida antes de recibir el archivo.
router.post('/:id/archivo', conUsuarioAutenticado, subidaPdf, ctrl.subirArchivo);
router.get('/:id/archivo', conUsuarioAutenticado, ctrl.descargarArchivo);
router.delete('/:id/archivo', conUsuarioAutenticado, ctrl.eliminarArchivo);

module.exports = router;
