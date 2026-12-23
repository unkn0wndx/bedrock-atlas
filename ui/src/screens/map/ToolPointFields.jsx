// Campos X y Z de un punto de una herramienta del mapa, en bloques de la superficie. Se
// llenan con lo que se elige en el mapa o en la lista, y también se pueden escribir (en una
// consola es lo más fácil: las coordenadas se leen en la tele).
//
// Lo escrito se manda al dejar de escribir un momento, con Enter o al salir del campo, para
// que el mapa no salte con cada número. Lo que está en los campos es siempre lo que se usa:
// si no son dos enteros, la herramienta se queda sin ese punto.

import { useEffect, useRef, useState } from 'react';
import { pointFromText, textFromPoint } from '../../map/map-tools.mjs';
import CoordFields from '../tools/CoordFields.jsx';

const TYPING_PAUSE_MS = 400;

const samePoint = (a, b) => a === b || Boolean(a && b && a.x === b.x && a.z === b.z);

/**
 * @param {{
 *   point: { x: number, z: number }|null,
 *   onType: (point: { x: number, z: number }|null) => void,
 *   describedBy?: string,
 * }} props
 */
export default function ToolPointFields({ point, onType, describedBy }) {
  const [text, setText] = useState(() => textFromPoint(point));
  const timerRef = useRef(null);
  /** El punto que ya tiene la herramienta: el último que llegó o que se mandó. */
  const knownRef = useRef(point);
  const onTypeRef = useRef(onType);
  onTypeRef.current = onType;

  // Un punto que no salió de estos campos (un clic en el mapa, un marcador) los llena.
  useEffect(() => {
    if (samePoint(point, knownRef.current)) return;
    knownRef.current = point;
    clearTimeout(timerRef.current);
    setText(textFromPoint(point));
  }, [point]);
  useEffect(() => () => clearTimeout(timerRef.current), []);

  function send(next) {
    clearTimeout(timerRef.current);
    const p = pointFromText(next);
    if (samePoint(p, knownRef.current)) return;
    knownRef.current = p;
    onTypeRef.current(p);
  }

  function onChange(field, value) {
    const next = { ...text, [field]: value };
    setText(next);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => send(next), TYPING_PAUSE_MS);
  }

  return (
    <div onBlur={() => send(text)} onKeyDown={(e) => e.key === 'Enter' && send(text)}>
      <CoordFields x={text.x} z={text.z} onChange={onChange} describedBy={describedBy} />
    </div>
  );
}
