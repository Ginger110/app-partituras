// Normalización de categorías de texto libre (instrumentación y estilo).
// Evita duplicados como "órgano", "Órgano" y "organo " en el catálogo y en los filtros.
const { ApiError } = require('./errores');

const LARGO_MIN = 2;
const LARGO_MAX = 60;

// "  órgano   tubular " -> "Órgano tubular"
function normalizar(valor) {
  const limpio = String(valor || '').replace(/\s+/g, ' ').trim();
  return limpio ? limpio.charAt(0).toLocaleUpperCase('es') + limpio.slice(1) : '';
}

// Clave de comparación: sin mayúsculas, tildes ni espacios extra ("Órgano" y "organo" -> "organo")
function clave(valor) {
  return String(valor || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
}

// Devuelve el valor a guardar: si ya existe uno equivalente en la colección, se reutiliza tal cual está escrito.
// existentes: lista de valores ya usados (por ejemplo, collection.distinct('instrumentacion')).
function resolver(valor, existentes, etiqueta) {
  const nuevo = normalizar(valor);
  if (nuevo.length < LARGO_MIN || nuevo.length > LARGO_MAX) {
    throw new ApiError(400, 'DATOS_INVALIDOS', `${etiqueta} debe tener entre ${LARGO_MIN} y ${LARGO_MAX} caracteres.`);
  }
  const k = clave(nuevo);
  const igual = existentes.find((e) => e && clave(e) === k);
  return igual || nuevo;
}

module.exports = { normalizar, clave, resolver, LARGO_MIN, LARGO_MAX };
