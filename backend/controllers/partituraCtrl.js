const crypto = require('crypto');
const PartituraModel = require('../models/PartituraModel');
const almacenamiento = require('../config/almacenamiento');
const categorias = require('../utils/categorias');
const ObraModel = require('../models/ObraModel');
const RatingModel = require('../models/RatingModel');
const BibliotecaModel = require('../models/BibliotecaModel');
const { ApiError, asyncHandler } = require('../utils/errores');
const { parseId } = require('../utils/ids');
const { dificultadInicial } = require('../utils/dificultad');
const { presentarPartitura, presentarRating } = require('../utils/presentadores');
const { conUsuarios } = require('../utils/cruzar');

const TIPOS_PRECIO = ['todos', 'gratis', 'pago'];
const ORDENES = ['popularidad', 'dificultad_asc', 'dificultad_desc', 'recientes'];
const lista = (v) => (v ? String(v).split(',').map((s) => s.trim()).filter(Boolean) : []);
const texto = (v) => (typeof v === 'string' ? v.trim() : '');
const esUrl = (v) => { try { const u = new URL(String(v).trim()); return u.protocol === 'http:' || u.protocol === 'https:'; } catch { return false; } };

// GET /partituras?q=&instrumentos=a,b&estilos=a,b&maxDificultad=&tipoPrecio=&orden=
const listar = asyncHandler(async (req, res) => {
  const { q, instrumentos, estilos, maxDificultad, tipoPrecio = 'todos', orden = 'popularidad' } = req.query;
  if (q !== undefined && typeof q !== 'string') throw new ApiError(400, 'PARAMETRO_INVALIDO', 'q debe ser un texto.');
  if (!TIPOS_PRECIO.includes(tipoPrecio)) throw new ApiError(400, 'PARAMETRO_INVALIDO', `tipoPrecio debe ser: ${TIPOS_PRECIO.join(', ')}.`);
  if (!ORDENES.includes(orden)) throw new ApiError(400, 'PARAMETRO_INVALIDO', `orden debe ser: ${ORDENES.join(', ')}.`);
  let max = null;
  if (maxDificultad !== undefined && maxDificultad !== '') {
    max = Number(maxDificultad);
    if (Number.isNaN(max) || max < 1 || max > 10) throw new ApiError(400, 'PARAMETRO_INVALIDO', 'maxDificultad debe ser un número entre 1 y 10.');
  }
  const docs = await PartituraModel.listar({ texto: q, instrumentos: lista(instrumentos), estilos: lista(estilos), maxDificultad: max, tipoPrecio, orden });
  res.json(docs.map(presentarPartitura));
});

// GET /partituras/facetas  (GROUP BY)
const facetas = asyncHandler(async (req, res) => res.json(await PartituraModel.facetas()));

// GET /partituras/:id
const obtener = asyncHandler(async (req, res) => {
  const p = await PartituraModel.porId(parseId(req.params.id));
  if (!p) throw new ApiError(404, 'PARTITURA_NO_ENCONTRADA', 'No existe una partitura con ese id.');
  res.json(presentarPartitura(p));
});

// POST /partituras  (CU03: obra nueva o variante de una obra existente)
const crear = asyncHandler(async (req, res) => {
  const d = req.body || {};
  const usuario = req.usuario;

  if (!texto(d.instrumentacion)) throw new ApiError(400, 'DATOS_INVALIDOS', 'La instrumentación es obligatoria.');
  // Instrumentación y estilo admiten valores nuevos ("Otra…"), pero se normalizan y, si ya existe uno
  // equivalente (sin importar mayúsculas ni tildes), se reutiliza: así no se duplican en los filtros.
  const instrumentacion = categorias.resolver(d.instrumentacion, await PartituraModel.valoresDe('instrumentacion'), 'La instrumentación');
  const estiloElegido = texto(d.estilo)
    ? categorias.resolver(d.estilo, [...(await PartituraModel.valoresDe('estilo')), ...(await ObraModel.valoresDe('estilo'))], 'El estilo')
    : null;
  // La URL externa es opcional: la partitura puede tener en su lugar un PDF propio (POST /partituras/:id/archivo)
  const url = d.url === undefined || d.url === null || String(d.url).trim() === '' ? null : String(d.url).trim();
  if (url && !esUrl(url)) throw new ApiError(400, 'DATOS_INVALIDOS', 'La URL debe comenzar con http:// o https://.');
  const precio = d.precio === undefined || d.precio === '' ? 0 : Number(d.precio);
  if (!Number.isInteger(precio) || precio < 0) throw new ApiError(400, 'DATOS_INVALIDOS', 'El precio debe ser un entero mayor o igual a 0.');
  const estimada = d.dificultadEstimada === undefined || d.dificultadEstimada === '' ? 4.0 : Number(d.dificultadEstimada);
  if (Number.isNaN(estimada) || estimada < 1 || estimada > 10) throw new ApiError(400, 'DATOS_INVALIDOS', 'La dificultad estimada debe estar entre 1 y 10.');

  let obra;
  let obraCreada = false;
  const modo = d.modo || (d.id_obra ? 'existente' : 'obra_nueva');
  if (modo === 'obra_nueva') {
    const nombreObra = texto(d.nombre_obra);
    const autorObra = texto(d.autor_obra);
    if (!nombreObra || !autorObra) throw new ApiError(400, 'DATOS_INVALIDOS', 'El título de la obra y el compositor son obligatorios.');
    obra = await ObraModel.crear({
      nombre: nombreObra, info: null, estilo: estiloElegido, autor: autorObra,
      anno: null, version: null, autor_version: null,
      subido_por: { _id: usuario._id, nombre: usuario.nombre },
    });
    obraCreada = true;
  } else if (modo === 'existente') {
    obra = await ObraModel.porId(parseId(String(d.id_obra), 'id_obra'));
    if (!obra) throw new ApiError(404, 'OBRA_NO_ENCONTRADA', 'No existe la obra seleccionada.');
  } else {
    throw new ApiError(400, 'DATOS_INVALIDOS', 'modo debe ser "obra_nueva" o "existente".');
  }

  const doc = await PartituraModel.crear({
    nombre: texto(d.nombre_partitura) || `${obra.nombre} (${instrumentacion})`,
    estilo: estiloElegido || obra.estilo || 'Sin clasificar',
    instrumentacion,
    obra: { _id: obra._id, nombre: obra.nombre, autor: obra.autor },
    arreglo: texto(d.arreglo) || 'Versión estándar',
    arreglista: texto(d.arreglista) || obra.autor,
    transcriptor: texto(d.transcriptor) || usuario.nombre,
    editor: texto(d.editor) || 'Comunidad Symphonia',
    url,
    info: texto(d.info) || 'Aportado por usuario.',
    precio,
    dificultad: dificultadInicial(estimada),
    creada_en: new Date(),
  });

  // Igual que en el frontend original: publicar cuenta como un primer rating "igual a mi nivel"
  await RatingModel.guardar({
    usuario: { _id: usuario._id, nombre: usuario.nombre },
    partitura: { _id: doc._id, nombre: doc.nombre },
    valor: 0,
    nivel_usuario: usuario.nivel_tecnico,
  });
  const actualizada = await PartituraModel.recalcularDificultad(doc._id);
  res.status(201).json({ partitura: presentarPartitura(actualizada), obra_creada: obraCreada, obra_id: obra._id.toString() });
});

// Solo quien subió la obra de la partitura o un moderador puede modificarla o eliminarla
async function verificarAutoria(usuario, partituraId) {
  const p = await PartituraModel.porId(partituraId);
  if (!p) throw new ApiError(404, 'PARTITURA_NO_ENCONTRADA', 'No existe una partitura con ese id.');
  if (usuario.rol === 'moderador') return p;
  const obra = await ObraModel.porId(p.obra._id);
  const autorId = obra && obra.subido_por && obra.subido_por._id;
  if (!autorId || !autorId.equals(usuario._id)) {
    throw new ApiError(403, 'SIN_PERMISO', 'Solo quien subió la partitura o un moderador puede modificarla.');
  }
  return p;
}

// PUT /partituras/:id/precio  (UPDATE de la Etapa 1)
const actualizarPrecio = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const precio = Number(req.body && req.body.precio);
  if (!Number.isInteger(precio) || precio < 0) throw new ApiError(400, 'DATOS_INVALIDOS', 'El precio debe ser un entero mayor o igual a 0.');
  await verificarAutoria(req.usuario, id);
  const r = await PartituraModel.actualizarPrecio(id, precio);
  if (!r.matchedCount) throw new ApiError(404, 'PARTITURA_NO_ENCONTRADA', 'No existe una partitura con ese id.');
  res.json({ mensaje: 'Precio actualizado.', id: id.toString(), precio });
});

// DELETE /partituras/:id  (DELETE de la Etapa 1, con limpieza de referencias)
const eliminar = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const partitura = await verificarAutoria(req.usuario, id);
  const limpieza = await PartituraModel.eliminarConReferencias(id);
  if (!limpieza) throw new ApiError(404, 'PARTITURA_NO_ENCONTRADA', 'No existe una partitura con ese id.');
  // Además de MongoDB, se borra su PDF del bucket
  if (partitura.archivo) await almacenamiento.eliminarSinFallar([partitura.archivo.clave]);
  limpieza.archivo = partitura.archivo ? 1 : 0;
  res.json({ mensaje: 'Partitura eliminada.', limpieza });
});

// GET /partituras/:id/ratings  (GROUP BY + detalle)
const listarRatings = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  if (!(await PartituraModel.porId(id))) throw new ApiError(404, 'PARTITURA_NO_ENCONTRADA', 'No existe una partitura con ese id.');
  const [resumen, ratings] = await Promise.all([RatingModel.resumenDe(id), RatingModel.deLaPartitura(id)]);
  // Consulta cruzada: ratings de MongoDB + nombre, avatar y nivel actuales de sus autores en TiDB
  res.json({ resumen, ratings: (await conUsuarios(ratings, 'usuario')).map(presentarRating) });
});

// POST /partituras/:id/ratings  (CU02) body: { valor: -1 | 0 | 1 }
const calificar = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const valor = req.body && req.body.valor;
  if (![-1, 0, 1].includes(valor)) throw new ApiError(400, 'DATOS_INVALIDOS', 'valor debe ser -1 (menos exigente), 0 (igual) o 1 (más exigente).');
  const partitura = await PartituraModel.porId(id);
  if (!partitura) throw new ApiError(404, 'PARTITURA_NO_ENCONTRADA', 'No existe una partitura con ese id.');
  const usuario = req.usuario;

  const { rating, nuevo } = await RatingModel.guardar({
    usuario: { _id: usuario._id, nombre: usuario.nombre },
    partitura: { _id: partitura._id, nombre: partitura.nombre },
    valor,
    nivel_usuario: usuario.nivel_tecnico, // foto del nivel al momento de calificar
  });
  const actualizada = await PartituraModel.recalcularDificultad(id);
  await BibliotecaModel.setMiCalificacion(usuario._id, id, valor);
  res.status(nuevo ? 201 : 200).json({
    partitura: presentarPartitura(actualizada),
    rating: presentarRating(rating),
    dificultadPrevia: partitura.dificultad.calculada,
    dificultadNueva: actualizada.dificultad.calculada,
  });
});

// DELETE /ratings/:id  (moderación: solo rol moderador)
const eliminarRating = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const rating = await RatingModel.porId(id);
  if (!rating) throw new ApiError(404, 'RATING_NO_ENCONTRADO', 'No existe un rating con ese id.');
  await RatingModel.eliminar(id);
  const partitura = await PartituraModel.recalcularDificultad(rating.partitura._id);
  await BibliotecaModel.limpiarCalificacionesDePartitura(rating.usuario._id, rating.partitura._id);
  res.json({ mensaje: 'Rating eliminado.', partitura: partitura ? presentarPartitura(partitura) : null });
});

// ---------------------------------------------------------------------------
// Archivo PDF de la partitura (bucket S3 compatible, privado)
// ---------------------------------------------------------------------------

// POST /partituras/:id/archivo  (multipart/form-data, campo "archivo")  — autor de la obra o moderador
const subirArchivo = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const partitura = await verificarAutoria(req.usuario, id);
  const f = req.file;
  if (!f) throw new ApiError(400, 'ARCHIVO_INVALIDO', 'Adjunta el PDF en el campo "archivo".');
  // Se revisa el contenido real, no solo la extensión: todo PDF empieza con "%PDF-"
  if (f.buffer.subarray(0, 5).toString('latin1') !== '%PDF-') {
    throw new ApiError(400, 'ARCHIVO_INVALIDO', 'El archivo no es un PDF válido.');
  }
  const claveAnterior = partitura.archivo && partitura.archivo.clave;
  const clave = `partituras/${id.toHexString()}/${crypto.randomUUID()}.pdf`;
  await almacenamiento.subir(clave, f.buffer, 'application/pdf');
  const archivo = {
    clave,
    nombre_original: (f.originalname || 'partitura.pdf').slice(0, 200),
    tamano_bytes: f.size,
    tipo: 'application/pdf',
    subido_en: new Date(),
    subido_por: req.usuario._id,
  };
  const actualizada = await PartituraModel.guardarArchivo(id, archivo);
  // Si reemplazó un PDF anterior, se borra del bucket
  if (claveAnterior) await almacenamiento.eliminarSinFallar([claveAnterior]);
  res.status(201).json({ mensaje: 'Archivo subido.', partitura: presentarPartitura(actualizada) });
});

// GET /partituras/:id/archivo  — requiere sesión. Devuelve un enlace firmado que vence en pocos minutos.
const descargarArchivo = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const p = await PartituraModel.porId(id);
  if (!p) throw new ApiError(404, 'PARTITURA_NO_ENCONTRADA', 'No existe una partitura con ese id.');
  if (!p.archivo) throw new ApiError(404, 'ARCHIVO_NO_ENCONTRADO', 'Esta partitura no tiene un PDF subido.');
  const enlace = await almacenamiento.enlaceDescarga(p.archivo.clave, p.archivo.nombre_original);
  res.json({ ...enlace, nombre: p.archivo.nombre_original, tamano_bytes: p.archivo.tamano_bytes });
});

// DELETE /partituras/:id/archivo  — autor de la obra o moderador
const eliminarArchivo = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const p = await verificarAutoria(req.usuario, id);
  if (!p.archivo) throw new ApiError(404, 'ARCHIVO_NO_ENCONTRADO', 'Esta partitura no tiene un PDF subido.');
  await almacenamiento.eliminar(p.archivo.clave);
  const actualizada = await PartituraModel.guardarArchivo(id, null);
  res.json({ mensaje: 'Archivo eliminado.', partitura: presentarPartitura(actualizada) });
});

// GET /ratings?limite=50  (solo moderador): últimas calificaciones con su autor actual (TiDB)
const ratingsRecientes = asyncHandler(async (req, res) => {
  const limite = req.query.limite === undefined ? 50 : Number(req.query.limite);
  if (!Number.isInteger(limite) || limite < 1 || limite > 200) throw new ApiError(400, 'PARAMETRO_INVALIDO', 'limite debe ser un entero entre 1 y 200.');
  const ratings = await RatingModel.recientes(limite);
  res.json((await conUsuarios(ratings, 'usuario')).map(presentarRating));
});

module.exports = {
  ratingsRecientes,
  listar, facetas, obtener, crear, actualizarPrecio, eliminar, listarRatings, calificar, eliminarRating,
  subirArchivo, descargarArchivo, eliminarArchivo,
};
