const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const UsuarioModel = require('../models/UsuarioModel');
const { ApiError, asyncHandler } = require('../utils/errores');
const { verificar: verificarScrypt } = require('../utils/clave');
const { presentarUsuario } = require('../utils/presentadores');
const { conEstadisticas } = require('../utils/cruzar');

const SALT_ROUNDS = 10;
const esEmail = (v) => typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

function firmarToken(usuario) {
  const payload = { id: String(usuario._id), email: usuario.email, nombre: usuario.nombre };
  return jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '24h' });
}

// El JWT viaja solo en una cookie HttpOnly: nunca en el cuerpo de la respuesta ni accesible desde JS
const esProduccion = () => process.env.NODE_ENV === 'production';
const opcionesCookie = () => ({
  httpOnly: true,
  secure: esProduccion(),
  sameSite: esProduccion() ? 'none' : 'lax',
  // Cookie particionada (CHIPS): el front y la API son sitios distintos en onrender.com,
  // y los navegadores bloquean las cookies de terceros que no son particionadas.
  partitioned: esProduccion(),
});

function enviarSesion(res, status, usuario) {
  res.cookie('token', firmarToken(usuario), { ...opcionesCookie(), maxAge: 24 * 60 * 60 * 1000 });
  res.status(status).json({ usuario: presentarUsuario(usuario) });
}

// POST /api/auth/register  body: { nombre, email, password }
const register = asyncHandler(async (req, res) => {
  const { nombre, email, password } = req.body || {};
  if (typeof nombre !== 'string' || !nombre.trim()) throw new ApiError(400, 'DATOS_INVALIDOS', 'El nombre es obligatorio.');
  if (!esEmail(email)) throw new ApiError(400, 'DATOS_INVALIDOS', 'El correo electrónico no es válido.');
  if (typeof password !== 'string' || password.length < 8) throw new ApiError(400, 'DATOS_INVALIDOS', 'La contraseña debe tener al menos 8 caracteres.');

  if (await UsuarioModel.existeEmail(email)) throw new ApiError(409, 'EMAIL_REGISTRADO', 'Ya existe una cuenta con ese correo.');

  const nombreLimpio = nombre.trim();
  let usuario;
  try {
    usuario = await UsuarioModel.crear({
      nombre: nombreLimpio,
      email,
      passwordHash: await bcrypt.hash(password, SALT_ROUNDS),
      createdAt: new Date(),
      // Valores por defecto que usa el resto de la app
      rol: 'usuario',
      nivel_tecnico: 1.0,
      nivel_base: 1.0,
      estilo: null,
      link_portafolio: null,
      instrumento_principal: '',
      instrumentos_secundarios: [],
      avatar_url: `https://ui-avatars.com/api/?name=${encodeURIComponent(nombreLimpio)}&background=random`,
      bio: '',
    });
  } catch (e) {
    // Carrera entre dos registros simultáneos con el mismo email
    if (e.code === 11000 || e.code === 'ER_DUP_ENTRY') throw new ApiError(409, 'EMAIL_REGISTRADO', 'Ya existe una cuenta con ese correo.');
    throw e;
  }
  enviarSesion(res, 201, usuario);
});

// POST /api/auth/login  body: { email, password }
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  if (!esEmail(email) || typeof password !== 'string' || !password) {
    throw new ApiError(400, 'DATOS_INVALIDOS', 'Indica correo y contraseña.');
  }

  const doc = await UsuarioModel.porEmailConHash(email);
  let valida = false;
  if (doc && doc.passwordHash) valida = await bcrypt.compare(password, doc.passwordHash);
  else if (doc && doc.contrasena_hash) valida = verificarScrypt(password, doc.contrasena_hash); // usuarios del seed (legado)
  if (!valida) throw new ApiError(401, 'CREDENCIALES_INVALIDAS', 'Correo o contraseña incorrectos.');

  const { passwordHash, contrasena_hash, ...usuario } = doc; // eslint-disable-line no-unused-vars
  enviarSesion(res, 200, usuario);
});

// POST /api/auth/logout  (borra la cookie de sesión)
const logout = (req, res) => {
  res.clearCookie('token', opcionesCookie());
  res.status(200).json({ mensaje: 'Sesión cerrada.' });
};

// GET /api/auth/perfil  (protegida)
const perfil = asyncHandler(async (req, res) => {
  const usuario = await UsuarioModel.porId(req.usuario._id);
  if (!usuario) throw new ApiError(401, 'USUARIO_NO_ENCONTRADO', 'La cuenta del token ya no existe.');
  res.json(presentarUsuario(await conEstadisticas(usuario)));
});

module.exports = { register, login, logout, perfil };
