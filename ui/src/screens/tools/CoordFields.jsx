import { useId } from 'react';
import { parseCoordinate } from '../../../../core/tools/index.mjs';
import SignedNumberInput from '../map/SignedNumberInput.jsx';

function CoordField({ axis, value, onChange, describedBy }) {
  const id = useId();
  const invalid = value.trim() !== '' && parseCoordinate(value) === null;
  return (
    <div className="tools-field">
      <label htmlFor={id}>{axis}</label>
      <SignedNumberInput id={id} className="tools-input" axis={axis} value={value} aria-invalid={invalid} aria-describedby={describedBy} onChange={onChange} />
    </div>
  );
}

/**
 * Par de campos X y Z (texto; se leen con parseCoordinate).
 * @param {{ x: string, z: string, onChange: (field: 'x'|'z', value: string) => void, describedBy?: string }} props
 */
export default function CoordFields({ x, z, onChange, describedBy }) {
  return (
    <div className="tools-xy">
      <CoordField axis="X" value={x} onChange={(v) => onChange('x', v)} describedBy={describedBy} />
      <CoordField axis="Z" value={z} onChange={(v) => onChange('z', v)} describedBy={describedBy} />
    </div>
  );
}
