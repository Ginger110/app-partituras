// Utilidades para instrumentación y estilo: listas base + valores ya usados en el catálogo,
// sin duplicados por mayúsculas o tildes ("Órgano" = "organo"). Misma regla que el backend.

export const INSTRUMENTACIONES_BASE = [
  'Piano solo', 'Piano a cuatro manos', 'Dos pianos', 'Violín y piano', 'Violonchelo y piano',
  'Guitarra clásica', 'Voz y piano', 'Voz y guitarra', 'Flauta traversa', 'Cuarteto de cuerdas', 'Ensamble de cámara',
];

export const ESTILOS_BASE = [
  'Barroco', 'Clásico', 'Romántico', 'Impresionista', 'Neoclásico', 'Contemporáneo',
  'Jazz', 'Tango', 'Folclore', 'Bossa nova', 'Ragtime',
];

export const LARGO_MIN = 2;
export const LARGO_MAX = 60;

export const clave = (v) =>
  String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

export const normalizar = (v) => {
  const limpio = String(v || '').replace(/\s+/g, ' ').trim();
  return limpio ? limpio.charAt(0).toLocaleUpperCase('es') + limpio.slice(1) : '';
};

// Lista base + valores de las facetas del catálogo ([{ valor, cantidad }]), sin repetir
export function combinarOpciones(base, facetas = []) {
  const vistas = new Set(base.map(clave));
  const extras = facetas
    .map((f) => (typeof f === 'string' ? f : f && f.valor))
    .filter((v) => v && !vistas.has(clave(v)) && vistas.add(clave(v)))
    .sort((a, b) => a.localeCompare(b, 'es'));
  return [...base, ...extras];
}

// Si el texto equivale a una opción existente, devuelve esa opción tal como está escrita
export const buscarEquivalente = (texto, opciones) => opciones.find((o) => clave(o) === clave(texto)) || null;
