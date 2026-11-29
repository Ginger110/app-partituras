import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/useApp';
import { api } from '../../models/services/api';
import BadgeDificultad from '../components/BadgeDificultad';
import EmptyState from '../components/EmptyState';
import './ModeracionPage.css';

// Vista de moderación (solo rol moderador).
// - Usuarios: datos de TiDB + actividad contada en MongoDB (consulta entre ambas BD).
// - Partituras: precio, PDF del bucket y eliminación.
// - Calificaciones: últimas calificaciones con su autor actual (TiDB).

const PESTANAS = [
  { id: 'usuarios', label: 'Usuarios', detalle: 'TiDB + MongoDB' },
  { id: 'partituras', label: 'Partituras', detalle: 'MongoDB + bucket' },
  { id: 'calificaciones', label: 'Calificaciones', detalle: 'MongoDB + TiDB' },
];

const TEXTO_VALOR = { 1: 'Más exigente', 0: 'Igual al nivel', '-1': 'Menos exigente' };
const formatoCLP = (n) => (n > 0 ? `$${Number(n).toLocaleString('es-CL')} CLP` : 'Gratis');

// Botón que pide un segundo clic para confirmar una acción destructiva
function BotonConfirmar({ children, onConfirm, disabled, title, ariaLabel }) {
  const [armado, setArmado] = useState(false);
  const [trabajando, setTrabajando] = useState(false);
  const temporizador = useRef(null);

  useEffect(() => () => clearTimeout(temporizador.current), []);

  const handleClick = async () => {
    if (!armado) {
      setArmado(true);
      temporizador.current = setTimeout(() => setArmado(false), 4000);
      return;
    }
    clearTimeout(temporizador.current);
    setTrabajando(true);
    try {
      await onConfirm();
    } finally {
      setTrabajando(false);
      setArmado(false);
    }
  };

  return (
    <button
      type="button"
      className={`btn-xs ${armado ? 'btn-danger-solid' : 'btn-ghost-danger'}`}
      onClick={handleClick}
      disabled={disabled || trabajando}
      title={title}
      aria-label={ariaLabel}
    >
      {trabajando ? 'Eliminando…' : armado ? '¿Confirmar?' : children}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Pestaña Usuarios
// ---------------------------------------------------------------------------
function TablaUsuarios({ yo, addToast }) {
  const [usuarios, setUsuarios] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [niveles, setNiveles] = useState({});

  const cargar = useCallback(async (q) => {
    setCargando(true);
    try {
      const lista = await api.usuarios(q);
      setUsuarios(lista);
      setNiveles(Object.fromEntries(lista.map((u) => [u.id, u.nivel_tecnico])));
    } catch (e) {
      addToast(e.message, 'error');
    } finally {
      setCargando(false);
    }
  }, [addToast]);

  // Búsqueda con una pequeña espera para no consultar en cada tecla
  useEffect(() => {
    const t = setTimeout(() => cargar(busqueda), 300);
    return () => clearTimeout(t);
  }, [busqueda, cargar]);

  const guardarNivel = async (u) => {
    const nivel = Number(niveles[u.id]);
    if (Number.isNaN(nivel) || nivel < 1 || nivel > 10) {
      addToast('El nivel técnico debe estar entre 1.0 y 10.0.', 'error');
      return;
    }
    try {
      const actualizado = await api.cambiarNivel(u.id, nivel);
      setUsuarios((prev) => prev.map((x) => (x.id === u.id ? { ...x, nivel_tecnico: actualizado.nivel_tecnico } : x)));
      addToast(`Nivel de ${u.nombre} actualizado a ${Number(actualizado.nivel_tecnico).toFixed(1)}.`, 'success');
    } catch (e) {
      addToast(e.message, 'error');
    }
  };

  const eliminar = async (u) => {
    try {
      const r = await api.eliminarUsuario(u.id);
      setUsuarios((prev) => prev.filter((x) => x.id !== u.id));
      const l = r.limpieza || {};
      addToast(`${u.nombre} eliminado. Se borraron ${l.obras || 0} obras, ${l.partituras || 0} partituras y ${l.ratings || 0} calificaciones.`, 'success', 6000);
    } catch (e) {
      addToast(e.message, 'error');
    }
  };

  return (
    <div className="tab-panel" role="tabpanel" aria-label="Usuarios">
      <div className="moderacion-toolbar">
        <input
          type="search"
          className="form-input moderacion-busqueda"
          placeholder="Buscar por nombre o correo…"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          aria-label="Buscar usuarios"
        />
        <span className="moderacion-contador">{cargando ? 'Cargando…' : `${usuarios.length} usuarios`}</span>
      </div>

      {!cargando && usuarios.length === 0 ? (
        <EmptyState title="Sin resultados" description="No hay usuarios que coincidan con la búsqueda." iconType="search" />
      ) : (
        <div className="repertory-table-wrapper">
          <table className="repertory-table">
            <thead>
              <tr>
                <th scope="col">Usuario</th>
                <th scope="col">Rol</th>
                <th scope="col">Nivel técnico</th>
                <th scope="col">Actividad</th>
                <th scope="col" className="text-center">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {usuarios.map((u) => {
                const esYo = yo && yo.id === u.id;
                const est = u.estadisticas || {};
                return (
                  <tr key={u.id} className="repertory-row">
                    <td>
                      <div className="repertory-piece-info">
                        <span className="repertory-piece-title">{u.nombre}{esYo ? ' (tú)' : ''}</span>
                        <span className="repertory-piece-meta">{u.email}</span>
                      </div>
                    </td>
                    <td>
                      <span className={`rol-pill ${u.rol === 'moderador' ? 'rol-pill-mod' : ''}`}>{u.rol}</span>
                    </td>
                    <td>
                      <div className="moderacion-inline-edit">
                        <input
                          type="number"
                          min="1"
                          max="10"
                          step="0.1"
                          className="form-input moderacion-input-corto"
                          value={niveles[u.id] ?? ''}
                          onChange={(e) => setNiveles((prev) => ({ ...prev, [u.id]: e.target.value }))}
                          aria-label={`Nivel técnico de ${u.nombre}`}
                        />
                        <button
                          type="button"
                          className="btn-secondary btn-xs"
                          onClick={() => guardarNivel(u)}
                          disabled={Number(niveles[u.id]) === Number(u.nivel_tecnico)}
                        >
                          Guardar
                        </button>
                      </div>
                    </td>
                    <td>
                      <span className="moderacion-actividad">
                        {est.obras_subidas || 0} obras · {est.ratings || 0} calif. · {est.repertorio || 0} en repertorio
                      </span>
                    </td>
                    <td className="text-right">
                      <div className="text-center">
                        <BotonConfirmar
                          onConfirm={() => eliminar(u)}
                          disabled={esYo}
                          title={esYo ? 'No puedes eliminar tu propia cuenta' : 'Elimina la cuenta y todo su contenido'}
                          ariaLabel={`Eliminar a ${u.nombre}`}
                        >
                          Eliminar
                        </BotonConfirmar>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pestaña Partituras
// ---------------------------------------------------------------------------
function TablaPartituras({ partituras, addToast, refrescarCatalogo }) {
  const [busqueda, setBusqueda] = useState('');
  const [precios, setPrecios] = useState({});

  useEffect(() => {
    setPrecios(Object.fromEntries(partituras.map((p) => [p.id, p.precio ?? 0])));
  }, [partituras]);

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return partituras;
    return partituras.filter((p) =>
      [p.nombre, p.obra_nombre, p.autor_obra, p.instrumentacion].some((t) => t && t.toLowerCase().includes(q))
    );
  }, [partituras, busqueda]);

  const guardarPrecio = async (p) => {
    const precio = Number(precios[p.id]);
    if (!Number.isInteger(precio) || precio < 0) {
      addToast('El precio debe ser un número entero mayor o igual a 0.', 'error');
      return;
    }
    try {
      await api.actualizarPrecio(p.id, precio);
      addToast(`Precio de "${p.nombre}" actualizado a ${formatoCLP(precio)}.`, 'success');
      await refrescarCatalogo();
    } catch (e) {
      addToast(e.message, 'error');
    }
  };

  const quitarPdf = async (p) => {
    try {
      await api.eliminarArchivo(p.id);
      addToast(`Se eliminó el PDF de "${p.nombre}" del bucket.`, 'success');
      await refrescarCatalogo();
    } catch (e) {
      addToast(e.message, 'error');
    }
  };

  const eliminar = async (p) => {
    try {
      await api.eliminarPartitura(p.id);
      addToast(`"${p.nombre}" eliminada del catálogo.`, 'success');
      await refrescarCatalogo();
    } catch (e) {
      addToast(e.message, 'error');
    }
  };

  return (
    <div className="tab-panel" role="tabpanel" aria-label="Partituras">
      <div className="moderacion-toolbar">
        <input
          type="search"
          className="form-input moderacion-busqueda"
          placeholder="Buscar por obra, edición, compositor o instrumento…"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          aria-label="Buscar partituras"
        />
        <span className="moderacion-contador">{visibles.length} partituras</span>
      </div>

      {visibles.length === 0 ? (
        <EmptyState title="Sin resultados" description="No hay partituras que coincidan con la búsqueda." iconType="search" />
      ) : (
        <div className="repertory-table-wrapper">
          <table className="repertory-table">
            <thead>
              <tr>
                <th scope="col">Obra / Edición</th>
                <th scope="col" className='text-center'>Cant. calif.</th>
                <th scope="col">Dificultad</th>
                <th scope="col">Precio (CLP)</th>
                <th scope="col">PDF</th>
                <th scope="col" className="text-center">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((p) => (
                <tr key={p.id} className="repertory-row">
                  <td>
                    <div className="repertory-piece-info">
                      <span className="repertory-piece-title">{p.obra_nombre || p.nombre}</span>
                      <span className="repertory-piece-meta">{p.nombre} • {p.instrumentacion}</span>
                    </div>
                  </td>
                  <td className='text-center'>{p.totalRatings}</td>
                  <td>
                    <BadgeDificultad score={p.dificultadCalculada} size="sm" />
                  </td>
                  <td>
                    <div className="moderacion-inline-edit">
                      <input
                        type="number"
                        min="0"
                        step="1"
                        className="form-input moderacion-input-precio"
                        value={precios[p.id] ?? ''}
                        onChange={(e) => setPrecios((prev) => ({ ...prev, [p.id]: e.target.value }))}
                        aria-label={`Precio de ${p.nombre}`}
                      />
                      <button
                        type="button"
                        className="btn-secondary btn-xs"
                        onClick={() => guardarPrecio(p)}
                        disabled={Number(precios[p.id]) === Number(p.precio ?? 0)}
                      >
                        Guardar
                      </button>
                    </div>
                  </td>
                  <td>
                    {p.archivo ? (
                      <div className="moderacion-inline-edit">
                        <span className="moderacion-actividad" title={p.archivo.nombre}>
                          {(p.archivo.tamano_bytes / 1024 / 1024).toFixed(1)} MB
                        </span>
                        <BotonConfirmar onConfirm={() => quitarPdf(p)} title="Borra el PDF del bucket" ariaLabel={`Quitar el PDF de ${p.nombre}`}>
                          &#10060;
                        </BotonConfirmar>
                      </div>
                    ) : (
                      <span className="moderacion-actividad">Sin PDF</span>
                    )}
                  </td>
                  <td className="text-center">
                    <BotonConfirmar
                      onConfirm={() => eliminar(p)}
                      title="Elimina la partitura, sus calificaciones, sus referencias y su PDF"
                      ariaLabel={`Eliminar ${p.nombre}`}
                    >
                      Eliminar
                    </BotonConfirmar>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pestaña Calificaciones
// ---------------------------------------------------------------------------
function TablaCalificaciones({ addToast, refrescarCatalogo }) {
  const [ratings, setRatings] = useState([]);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    let activo = true;
    api.ratingsRecientes(100)
      .then((lista) => { if (activo) setRatings(lista); })
      .catch((e) => addToast(e.message, 'error'))
      .finally(() => { if (activo) setCargando(false); });
    return () => { activo = false; };
  }, [addToast]);

  const eliminar = async (r) => {
    try {
      await api.eliminarRating(r.id);
      setRatings((prev) => prev.filter((x) => x.id !== r.id));
      addToast('Calificación eliminada; se recalculó la dificultad de la partitura.', 'success');
      await refrescarCatalogo();
    } catch (e) {
      addToast(e.message, 'error');
    }
  };

  if (!cargando && ratings.length === 0) {
    return <EmptyState title="Aún no hay calificaciones" description="Cuando los músicos califiquen partituras aparecerán aquí." iconType="music" />;
  }

  return (
    <div className="tab-panel" role="tabpanel" aria-label="Calificaciones">
      <div className="moderacion-toolbar">
        <span className="moderacion-contador">{cargando ? 'Cargando…' : `Últimas ${ratings.length} calificaciones`}</span>
      </div>
      <div className="repertory-table-wrapper">
        <table className="repertory-table">
          <thead>
            <tr>
              <th scope="col">Usuario</th>
              <th scope="col">Partitura</th>
              <th scope="col">Calificación</th>
              <th scope="col">Nivel al calificar / actual</th>
              <th scope="col" className="text-center">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {ratings.map((r) => (
              <tr key={r.id} className="repertory-row">
                <td><span className="repertory-piece-title">{r.usuario || 'Usuario eliminado'}</span></td>
                <td><span>{r.partitura || '—'}</span></td>
                <td><span className="moderacion-actividad">{TEXTO_VALOR[r.valor] ?? r.valor}</span></td>
                <td>
                  <span className="moderacion-actividad">
                    {r.nivel_usuario != null ? Number(r.nivel_usuario).toFixed(1) : '—'} / {r.usuario_nivel_actual != null ? Number(r.usuario_nivel_actual).toFixed(1) : '—'}
                  </span>
                </td>
                <td className="text-center">
                    <BotonConfirmar onConfirm={() => eliminar(r)} title="Elimina la calificación y recalcula la dificultad" ariaLabel={`Eliminar la calificación de ${r.usuario}`}>
                      Eliminar
                    </BotonConfirmar>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
export default function ModeracionPage() {
  const { user, partituras, addToast, refrescarCatalogo } = useApp();
  const [pestana, setPestana] = useState('usuarios');
  // addToast cambia en cada render del contexto: se envuelve en una función estable para no repetir las cargas
  const toastRef = useRef(addToast);
  useEffect(() => { toastRef.current = addToast; }, [addToast]);
  const avisar = useCallback((...args) => toastRef.current(...args), []);

  if (!user || user.rol !== 'moderador') {
    return (
      <div className="auth-gate">
        <h2 className="auth-title">Sección solo para moderadores</h2>
        <p className="auth-subtitle">Tu cuenta no tiene el rol de moderador.</p>
      </div>
    );
  }

  return (
    <div className="moderacion-view">
      <div className="subir-container moderacion-container">
        <div className="subir-header-card">
          <div className="subir-header-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#4F46E5" strokeWidth="2.2">
              <path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"></path>
            </svg>
          </div>
          <div>
            <h1 className="subir-title">Moderación</h1>
            <p className="subir-subtitle">Administra usuarios, partituras y calificaciones de la comunidad.</p>
          </div>
        </div>
        <div className="profile-tabs-wrapper">
          <div className="profile-tabs-nav" role="tablist" aria-label="Secciones de moderación">
            {PESTANAS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={pestana === t.id}
                className={`profile-tab-btn ${pestana === t.id ? 'profile-tab-active' : ''}`}
                onClick={() => setPestana(t.id)}
              >
                <span>{t.label}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="profile-tab-content">
          {pestana === 'usuarios' && <TablaUsuarios yo={user} addToast={avisar} />}
          {pestana === 'partituras' && <TablaPartituras partituras={partituras} addToast={avisar} refrescarCatalogo={refrescarCatalogo} />}
          {pestana === 'calificaciones' && <TablaCalificaciones addToast={avisar} refrescarCatalogo={refrescarCatalogo} />}
        </div>
      </div>
    </div>
  );
}
