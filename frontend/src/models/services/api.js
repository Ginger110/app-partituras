// Cliente HTTP de la API REST (MongoDB). Reemplaza a models/mockData.js.
// La URL base se configura con VITE_API_URL (ver .env.example).
const BASE = (import.meta.env?.VITE_API_URL || 'http://localhost:3000/api').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(status, codigo, mensaje) {
    super(mensaje);
    this.status = status;
    this.codigo = codigo;
  }
}

// --- Sesión JWT ---
// El token vive en una cookie HttpOnly que pone el servidor: JS no puede leerlo y el navegador
// lo adjunta solo gracias a credentials: 'include'. Aquí no se guarda nada en localStorage.
export const SESION_EXPIRADA = 'scorepulse:sesion-expirada';

const CODIGOS_SESION_INVALIDA = ['TOKEN_EXPIRADO', 'TOKEN_INVALIDO', 'TOKEN_REQUERIDO', 'USUARIO_NO_ENCONTRADO'];

// body: objeto que se envía como JSON. formData: FormData (archivos); el navegador pone el Content-Type multipart.
async function pedir(ruta, { method = 'GET', body, formData } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let respuesta;
  try {
    respuesta = await fetch(`${BASE}${ruta}`, {
      method,
      headers,
      credentials: 'include',
      body: formData ?? (body !== undefined ? JSON.stringify(body) : undefined)
    });
  } catch {
    throw new ApiError(0, 'SIN_CONEXION', 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.');
  }

  const texto = await respuesta.text();
  let datos = null;
  try {
    datos = texto ? JSON.parse(texto) : null;
  } catch {
    // respuesta que no es JSON
  }

  if (!respuesta.ok) {
    // Cookie ausente, vencida o inválida: se cierra la sesión local (AuthContext escucha este evento)
    if ((respuesta.status === 401 || respuesta.status === 403) && CODIGOS_SESION_INVALIDA.includes(datos?.error?.codigo)) {
      window.dispatchEvent(new Event(SESION_EXPIRADA));
    }
    throw new ApiError(
      respuesta.status,
      datos?.error?.codigo,
      datos?.error?.mensaje || `Error ${respuesta.status} del servidor.`
    );
  }
  return datos;
}

// Arma el query string omitiendo valores vacíos; los arreglos se envían separados por coma
function queryString(params) {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([clave, valor]) => {
    if (valor === undefined || valor === null || valor === '') return;
    if (Array.isArray(valor)) {
      if (valor.length) sp.set(clave, valor.join(','));
      return;
    }
    sp.set(clave, valor);
  });
  const s = sp.toString();
  return s ? `?${s}` : '';
}

export const api = {
  // Autenticación (JWT)
  registrar: (datos) => pedir('/auth/register', { method: 'POST', body: datos }),
  iniciarSesion: (credenciales) => pedir('/auth/login', { method: 'POST', body: credenciales }),
  perfil: () => pedir('/auth/perfil'),
  cerrarSesion: () => pedir('/auth/logout', { method: 'POST' }),

  // Usuario actual (el del token; sin token, el usuario demo)
  usuarioActual: () => pedir('/usuarios/me'),
  actualizarPerfil: (campos) => pedir('/usuarios/me', { method: 'PUT', body: campos }),

  // Catálogo
  obras: () => pedir('/obras'),
  partituras: (filtros = {}) => pedir(`/partituras${queryString(filtros)}`),
  facetas: () => pedir('/partituras/facetas'),
  crearPartitura: (datos) => pedir('/partituras', { method: 'POST', body: datos }),
  calificar: (id, valor) => pedir(`/partituras/${id}/ratings`, { method: 'POST', body: { valor } }),

  // PDF de la partitura (bucket privado en la nube): se sube por la API y se descarga con un enlace temporal
  subirArchivo: (id, archivo) => {
    const fd = new FormData();
    fd.append('archivo', archivo);
    return pedir(`/partituras/${id}/archivo`, { method: 'POST', formData: fd });
  },
  enlaceArchivo: (id) => pedir(`/partituras/${id}/archivo`),

  // Repertorio y favoritos
  repertorio: () => pedir('/usuarios/me/repertorio'),
  agregarRepertorio: (partituraId) => pedir('/usuarios/me/repertorio', { method: 'POST', body: { partituraId } }),
  quitarRepertorio: (id) => pedir(`/usuarios/me/repertorio/${id}`, { method: 'DELETE' }),
  favoritos: () => pedir('/usuarios/me/favoritos'),
  agregarFavorito: (partituraId) => pedir('/usuarios/me/favoritos', { method: 'POST', body: { partituraId } }),
  quitarFavorito: (id) => pedir(`/usuarios/me/favoritos/${id}`, { method: 'DELETE' }),

  // Moderación (solo rol moderador; la API responde 403 a los demás)
  usuarios: (q) => pedir(`/usuarios${queryString({ q })}`),
  cambiarNivel: (id, nivel_tecnico) => pedir(`/usuarios/${id}/nivel`, { method: 'PUT', body: { nivel_tecnico } }),
  eliminarUsuario: (id) => pedir(`/usuarios/${id}`, { method: 'DELETE' }),
  ratingsRecientes: (limite = 50) => pedir(`/ratings${queryString({ limite })}`),
  eliminarRating: (id) => pedir(`/ratings/${id}`, { method: 'DELETE' }),
  actualizarPrecio: (id, precio) => pedir(`/partituras/${id}/precio`, { method: 'PUT', body: { precio } }),
  eliminarPartitura: (id) => pedir(`/partituras/${id}`, { method: 'DELETE' }),
  eliminarArchivo: (id) => pedir(`/partituras/${id}/archivo`, { method: 'DELETE' })
};
