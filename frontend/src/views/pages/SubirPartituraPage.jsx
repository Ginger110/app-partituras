import { useState } from 'react';
import { useApp } from '../../context/useApp';
import { isValidUrl } from '../../utils/difficultyUtils';
import BadgeDificultad from '../components/BadgeDificultad';
import SelectConOtra from '../components/SelectConOtra';
import { INSTRUMENTACIONES_BASE, ESTILOS_BASE, combinarOpciones, LARGO_MIN, LARGO_MAX } from '../../utils/categorias';

const MAX_PDF_MB = 25;
const formatearTamano = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

export default function SubirPartituraPage() {
  const { obras, createPartitura, setCurrentView, uiState, addToast, facetas } = useApp();

  const [modo, setModo] = useState('obra_nueva'); // 'obra_nueva' | 'arreglo_existente'

  const [form, setForm] = useState({
    // Modo A: Obra nueva
    nombre_obra: '',
    autor_obra: '',
    // Modo B: Obra existente
    id_obra: obras[0]?.id || 1,
    // Comunes
    nombre_partitura: '',
    instrumentacion: 'Piano solo',
    estilo: 'Romántico',
    arreglo: 'Transcripción Urtext',
    arreglista: '',
    transcriptor: '',
    editor: '',
    dificultadEstimada: 4.5,
    precio: 0,
    url: '',
    info: ''
  });

  const [errors, setErrors] = useState({});
  // Opciones = lista base + las que ya existen en el catálogo (así una instrumentación agregada antes aparece en la lista)
  const opcionesInstrumentacion = combinarOpciones(INSTRUMENTACIONES_BASE, facetas && facetas.instrumentaciones);
  const opcionesEstilo = combinarOpciones(ESTILOS_BASE, facetas && facetas.estilos);
  // PDF que se subirá al bucket en la nube (opcional si se indica una URL externa)
  const [archivo, setArchivo] = useState(null);
  const [enviando, setEnviando] = useState(false);

  const handleArchivoChange = (e) => {
    const f = e.target.files && e.target.files[0];
    setArchivo(f || null);
    setErrors(prev => ({ ...prev, archivo: null, url: null }));
  };

  const handleInputChange = (field, value) => {
    setForm(prev => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: null }));
    }
  };

  const validate = () => {
    const errs = {};

    if (modo === 'obra_nueva') {
      if (!form.nombre_obra.trim()) {
        errs.nombre_obra = 'Debes ingresar el título de la obra original.';
      }
      if (!form.autor_obra.trim()) {
        errs.autor_obra = 'Debes ingresar el nombre del compositor.';
      }
    } else {
      if (!form.id_obra) {
        errs.id_obra = 'Debes seleccionar una obra existente.';
      }
    }

    if (!form.nombre_partitura.trim()) {
      errs.nombre_partitura = 'El título de la partitura / edición es obligatorio.';
    }

    if (!form.instrumentacion) {
      errs.instrumentacion = 'Selecciona la instrumentación o escribe una nueva.';
    } else if (form.instrumentacion.length < LARGO_MIN || form.instrumentacion.length > LARGO_MAX) {
      errs.instrumentacion = `La instrumentación debe tener entre ${LARGO_MIN} y ${LARGO_MAX} caracteres.`;
    }
    if (!form.estilo) {
      errs.estilo = 'Selecciona el estilo o escribe uno nuevo.';
    } else if (form.estilo.length < LARGO_MIN || form.estilo.length > LARGO_MAX) {
      errs.estilo = `El estilo debe tener entre ${LARGO_MIN} y ${LARGO_MAX} caracteres.`;
    }

    // Archivo PDF (se guarda en el bucket) y/o URL externa: al menos uno de los dos
    if (archivo) {
      const esPdf = archivo.type === 'application/pdf' || /\.pdf$/i.test(archivo.name);
      if (!esPdf) {
        errs.archivo = 'Solo se aceptan archivos PDF.';
      } else if (archivo.size > MAX_PDF_MB * 1024 * 1024) {
        errs.archivo = `El PDF no puede superar los ${MAX_PDF_MB} MB (este pesa ${formatearTamano(archivo.size)}).`;
      }
    }
    if (form.url && form.url.trim()) {
      if (!isValidUrl(form.url)) {
        errs.url = 'Formato de URL inválido. Debe comenzar con http:// o https:// (ej: https://imslp.org/...)';
      }
    } else if (!archivo) {
      errs.url = 'Sube el PDF de la partitura o indica un enlace a la fuente oficial.';
    }

    const diffNum = parseFloat(form.dificultadEstimada);
    if (isNaN(diffNum) || diffNum < 1.0 || diffNum > 10.0) {
      errs.dificultadEstimada = 'La dificultad estimada debe ser un número entre 1.0 y 10.0.';
    }

    return errs;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (enviando) return;
    const validationErrors = validate();

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      addToast('Hay campos requeridos incompletos o con formato inválido.', 'error');
      return;
    }

    setEnviando(true);
    try {
      await createPartitura({ modo, ...form }, archivo);
    } finally {
      setEnviando(false);
    }
  };

  // Si uiState === 'error', simular validaciones visuales en rojo
  const displayedErrors = uiState === 'error' ? {
    nombre_obra: 'Campo obligatorio: ingresa el título de la obra original.',
    autor_obra: 'Campo obligatorio: ingresa el nombre del compositor.',
    nombre_partitura: 'Título de la edición obligatorio.',
    url: 'Error de validación: sube el PDF o indica una URL que comience con https://'
  } : errors;

  return (
    <div className="subir-view" aria-label="Subir Nueva Partitura">
      <div className="subir-container">
        {/* Encabezado */}
        <div className="subir-header-card">
          <div className="subir-header-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#4F46E5" strokeWidth="2.2">
              <path d="M12 5v14M5 12h14"></path>
            </svg>
          </div>
          <div>
            <h1 className="subir-title">Publicar Obra o Arreglo en el Catálogo</h1>
            <p className="subir-subtitle">
              Sube una partitura nueva o aporta un arreglo/transcripción a una obra ya catalogada. El sistema calibrará su dificultad dinámicamente con los ratings comunitarios.
            </p>
          </div>
        </div>

        {/* Formulario */}
        <form onSubmit={handleSubmit} className="subir-form-card" noValidate>
          {/* 1. SELECTOR DE MODALIDAD (RADIO BUTTONS) */}
          <div className="modalidad-selection-section">
            <span className="modalidad-title">1. Selecciona la Modalidad de Publicación:</span>
            <div className="modalidad-radios-grid">
              <label
                className={`modalidad-radio-card ${modo === 'obra_nueva' ? 'modalidad-radio-active' : ''}`}
                onClick={() => setModo('obra_nueva')}
              >
                <div className="modalidad-card-top">
                  <input
                    type="radio"
                    name="modalidadSubida"
                    value="obra_nueva"
                    checked={modo === 'obra_nueva'}
                    onChange={() => setModo('obra_nueva')}
                  />
                  <div className="modalidad-badge">Opción A</div>
                </div>
                <div className="modalidad-card-info">
                  <h3 className="modalidad-label">Obra Inexistente (Nueva)</h3>
                  <p className="modalidad-desc">
                    Registra una obra que aún no figura en la base de datos junto con su primera partitura.
                  </p>
                </div>
              </label>

              <label
                className={`modalidad-radio-card ${modo === 'arreglo_existente' ? 'modalidad-radio-active' : ''}`}
                onClick={() => setModo('arreglo_existente')}
              >
                <div className="modalidad-card-top">
                  <input
                    type="radio"
                    name="modalidadSubida"
                    value="arreglo_existente"
                    checked={modo === 'arreglo_existente'}
                    onChange={() => setModo('arreglo_existente')}
                  />
                  <div className="modalidad-badge">Opción B</div>
                </div>
                <div className="modalidad-card-info">
                  <h3 className="modalidad-label">Nueva Versión / Arreglo</h3>
                  <p className="modalidad-desc">
                    Asocia una nueva edición, arreglo o transcripción instrumental a una obra ya existente.
                  </p>
                </div>
              </label>
            </div>
          </div>

          {/* 2. CAMPOS CONDICIONALES SEGÚN MODALIDAD */}
          <div className="form-section-box">
            <h3 className="form-subheading">
              {modo === 'obra_nueva' ? '2. Datos de la Obra Original' : '2. Selección de Obra Existente'}
            </h3>

            {modo === 'obra_nueva' ? (
              <div className="form-grid-2">
                <div className="form-field-group">
                  <label htmlFor="obra-nombre" className="form-label">
                    Título de la Obra <span className="req-star">*</span>
                  </label>
                  <input
                    id="obra-nombre"
                    type="text"
                    className={`form-input ${displayedErrors.nombre_obra ? 'form-input-error' : ''}`}
                    placeholder="Ej: Claro de Luna, Danza Macabra, etc."
                    value={form.nombre_obra}
                    onChange={(e) => handleInputChange('nombre_obra', e.target.value)}
                  />
                  {displayedErrors.nombre_obra && (
                    <span className="field-error-msg">{displayedErrors.nombre_obra}</span>
                  )}
                </div>

                <div className="form-field-group">
                  <label htmlFor="obra-autor" className="form-label">
                    Compositor / Autor <span className="req-star">*</span>
                  </label>
                  <input
                    id="obra-autor"
                    type="text"
                    className={`form-input ${displayedErrors.autor_obra ? 'form-input-error' : ''}`}
                    placeholder="Ej: Claude Debussy, Camille Saint-Saëns..."
                    value={form.autor_obra}
                    onChange={(e) => handleInputChange('autor_obra', e.target.value)}
                  />
                  {displayedErrors.autor_obra && (
                    <span className="field-error-msg">{displayedErrors.autor_obra}</span>
                  )}
                </div>
              </div>
            ) : (
              <div className="form-field-group">
                <label htmlFor="obra-select" className="form-label">
                  Selecciona la Obra Registrada <span className="req-star">*</span>
                </label>
                <select
                  id="obra-select"
                  className="form-select"
                  value={form.id_obra}
                  onChange={(e) => handleInputChange('id_obra', e.target.value)}
                >
                  {obras.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.nombre} — {o.autor} ({o.epoca})
                    </option>
                  ))}
                </select>
                <span className="field-hint">
                  Esta nueva partitura quedará vinculada al registro maestro de la obra para estadísticas cruzadas.
                </span>
              </div>
            )}
          </div>

          {/* 3. DETALLES DE LA EDICIÓN / PARTITURA */}
          <div className="form-section-box">
            <h3 className="form-subheading">3. Ficha Técnica de la Partitura y Enlace</h3>

            <div className="form-grid-2">
              <div className="form-field-group">
                <label htmlFor="partitura-nombre" className="form-label">
                  Título de la Edición / Versión <span className="req-star">*</span>
                </label>
                <input
                  id="partitura-nombre"
                  type="text"
                  className={`form-input ${displayedErrors.nombre_partitura ? 'form-input-error' : ''}`}
                  placeholder="Ej: Edición Urtext con digitaciones para concierto"
                  value={form.nombre_partitura}
                  onChange={(e) => handleInputChange('nombre_partitura', e.target.value)}
                />
                {displayedErrors.nombre_partitura && (
                  <span className="field-error-msg">{displayedErrors.nombre_partitura}</span>
                )}
              </div>

              <div className="form-field-group">
                <label htmlFor="partitura-inst" className="form-label">
                  Instrumentación <span className="req-star">*</span>
                </label>
                <SelectConOtra
                  id="partitura-inst"
                  value={form.instrumentacion}
                  onChange={(v) => handleInputChange('instrumentacion', v)}
                  opciones={opcionesInstrumentacion}
                  error={displayedErrors.instrumentacion}
                  placeholder="Ej: Órgano, Arpa, Clarinete y piano"
                />
                {displayedErrors.instrumentacion && (
                  <span className="field-error-msg">{displayedErrors.instrumentacion}</span>
                )}
              </div>

              <div className="form-field-group">
                <label htmlFor="partitura-estilo" className="form-label">
                  Época / Estilo Musical
                </label>
                <SelectConOtra
                  id="partitura-estilo"
                  value={form.estilo}
                  onChange={(v) => handleInputChange('estilo', v)}
                  opciones={opcionesEstilo}
                  error={displayedErrors.estilo}
                  placeholder="Ej: Minimalismo, Música sacra, Rock"
                />
                {displayedErrors.estilo && (
                  <span className="field-error-msg">{displayedErrors.estilo}</span>
                )}
              </div>

              <div className="form-field-group">
                <label htmlFor="partitura-editor" className="form-label">
                  Editor / Transcriptor / Arreglista
                </label>
                <input
                  id="partitura-editor"
                  type="text"
                  className="form-input"
                  placeholder="Ej: Bärenreiter, Henle Verlag o Nombre del músico"
                  value={form.editor}
                  onChange={(e) => handleInputChange('editor', e.target.value)}
                />
              </div>

              <div className="form-field-group">
                <label htmlFor="partitura-diff" className="form-label">
                  Dificultad Técnica Inicial Estimada (1.0 - 10.0)
                </label>
                <div className="diff-input-row">
                  <input
                    id="partitura-diff"
                    type="range"
                    min="1.0"
                    max="10.0"
                    step="0.5"
                    value={form.dificultadEstimada}
                    onChange={(e) => handleInputChange('dificultadEstimada', parseFloat(e.target.value))}
                    className="filter-range-slider"
                  />
                  <BadgeDificultad score={parseFloat(form.dificultadEstimada)} size="md" />
                </div>
                <span className="field-hint">
                  Puntaje semilla de partida; luego evolucionará con los ratings de otros músicos.
                </span>
              </div>

              <div className="form-field-group">
                <label htmlFor="partitura-precio" className="form-label">
                  Precio de Licencia (CLP)
                </label>
                <input
                  id="partitura-precio"
                  type="number"
                  min="0"
                  step="500"
                  className="form-input"
                  placeholder="0 para Acceso Libre (Gratis)"
                  value={form.precio}
                  onChange={(e) => handleInputChange('precio', e.target.value)}
                />
                <span className="field-hint">Ingresa 0 si la obra es de dominio público o descarga libre.</span>
              </div>
            </div>

            {/* ARCHIVO PDF: se guarda en el bucket privado en la nube (Backblaze B2) */}
            <div className="form-field-group url-highlight-group">
              <label htmlFor="partitura-archivo" className="form-label">
                Archivo PDF de la Partitura <span className="req-star">*</span>
              </label>
              <input
                id="partitura-archivo"
                type="file"
                accept="application/pdf,.pdf"
                className={`form-file form-input ${displayedErrors.archivo ? 'form-input-error' : ''}`}
                onChange={handleArchivoChange}
              />
              {archivo && !displayedErrors.archivo && (
                <span className="field-hint">Seleccionado: {archivo.name} ({formatearTamano(archivo.size)})</span>
              )}
              {displayedErrors.archivo && (
                <span className="field-error-msg">{displayedErrors.archivo}</span>
              )}
              <span className="field-hint">
                Máximo {MAX_PDF_MB} MB. Se guarda de forma privada en la nube y se descarga con un enlace temporal. Si no tienes el PDF, indica abajo el enlace a la fuente oficial.
              </span>
            </div>

            {/* URL EXTERNA (opcional si se sube el PDF) */}
            <div className="form-field-group url-highlight-group">
              <label htmlFor="partitura-url" className="form-label">
                URL de la Fuente Oficial {archivo ? '(opcional)' : <span className="req-star">*</span>}
              </label>
              <div className="url-input-wrapper">
                <svg className="url-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71"></path>
                  <path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71"></path>
                </svg>
                <input
                  id="partitura-url"
                  type="url"
                  className={`form-input url-input ${displayedErrors.url ? 'form-input-error' : ''}`}
                  placeholder="https://imslp.org/... o https://midominio.com/partitura.pdf"
                  value={form.url}
                  onChange={(e) => handleInputChange('url', e.target.value)}
                />
              </div>
              {displayedErrors.url && (
                <span className="field-error-msg">{displayedErrors.url}</span>
              )}
              <span className="field-hint">
                Enlace al archivo de la partitura o a un repositorio público (por ejemplo IMSLP). Obligatorio solo si no subes el PDF.
              </span>
            </div>

            {/* Notas adicionales */}
            <div className="form-field-group">
              <label htmlFor="partitura-info" className="form-label">
                Notas de Ejecución / Información Técnica
              </label>
              <textarea
                id="partitura-info"
                rows="3"
                className="form-textarea"
                placeholder="Indica recomendaciones de tempo, compases complejos o sugerencias pedagógicas..."
                value={form.info}
                onChange={(e) => handleInputChange('info', e.target.value)}
              />
            </div>
          </div>

          {/* Botones de acción */}
          <div className="form-submit-footer">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setCurrentView('catalogo')}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="btn-primary btn-submit-score btn-sm"
              disabled={enviando}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="20 6 9 17 4 12"></polyline>
              </svg>
              {enviando ? (archivo ? 'Subiendo PDF…' : 'Publicando…') : 'Publicar Partitura en el Catálogo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
