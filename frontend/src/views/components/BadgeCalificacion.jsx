import './BadgeCalificacion.css';

// Etiqueta de una calificación relativa (-1, 0, 1) con los mismos colores e íconos
// que las opciones del modal "Calificar Dificultad Técnica":
//   -1 Menos exigente → verde · 0 Igual al nivel → ámbar · 1 Más exigente → violeta
const VARIANTES = {
  '-1': { clase: 'calif-menos', texto: 'Menos exigente', icono: <polyline points="6 9 12 15 18 9"></polyline> },
  0: { clase: 'calif-igual', texto: 'Igual al nivel', icono: <line x1="5" y1="12" x2="19" y2="12"></line> },
  1: { clase: 'calif-mas', texto: 'Más exigente', icono: <polyline points="18 15 12 9 6 15"></polyline> },
};

export default function BadgeCalificacion({ valor, texto }) {
  const v = VARIANTES[String(valor)];
  if (!v) return <span className="calif-badge">{valor}</span>;
  return (
    <span className={`calif-badge ${v.clase}`}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {v.icono}
      </svg>
      {texto || v.texto}
    </span>
  );
}
