import { useState } from 'react';
import './SelectConOtra.css';
import { buscarEquivalente, normalizar, LARGO_MAX } from '../../utils/categorias';

const OTRA = '__otra__';

// Select con una última opción "Otra (escribir)…" que muestra un campo de texto.
// value / onChange trabajan siempre con el texto final (por ejemplo "Órgano").
// Si lo escrito ya existe con otra forma ("organo"), se usa la opción existente.
export default function SelectConOtra({ id, value, onChange, opciones, error, placeholder = 'Escribe una opción nueva', etiquetaOtra = 'Otra (escribir)…' }) {
  const esConocido = opciones.includes(value);
  const [modoOtra, setModoOtra] = useState(Boolean(value) && !esConocido);
  const [texto, setTexto] = useState(esConocido ? '' : value || '');

  const equivalente = modoOtra && texto.trim() ? buscarEquivalente(texto, opciones) : null;

  const handleSelect = (e) => {
    if (e.target.value === OTRA) {
      setModoOtra(true);
      onChange(normalizar(texto));
    } else {
      setModoOtra(false);
      onChange(e.target.value);
    }
  };

  const handleTexto = (e) => {
    const t = e.target.value;
    setTexto(t);
    onChange(buscarEquivalente(t, opciones) || normalizar(t));
  };

  return (
    <>
      <select
        id={id}
        className={`form-select ${error && !modoOtra ? 'form-input-error' : ''}`}
        value={modoOtra ? OTRA : value}
        onChange={handleSelect}
      >
        {opciones.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
        <option value={OTRA}>{etiquetaOtra}</option>
      </select>

      {modoOtra && (
        <input
          id={`${id}-otra`}
          type="text"
          className={`form-input select-otra-input ${error ? 'form-input-error' : ''}`}
          placeholder={placeholder}
          value={texto}
          maxLength={LARGO_MAX}
          onChange={handleTexto}
          aria-label={placeholder}
          autoFocus
        />
      )}

      {equivalente && (
        <span className="field-hint">Ya existe «{equivalente}»: se usará esa opción para no duplicarla.</span>
      )}
    </>
  );
}
