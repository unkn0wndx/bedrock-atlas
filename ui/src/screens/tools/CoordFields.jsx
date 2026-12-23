import { parseCoordinate } from '../../../../core/tools/index.mjs';
import { selectOnFocus } from '../map/select-on-focus.js';

function CoordField({ label, value, onChange, describedBy }) {
  const invalid = value.trim() !== '' && parseCoordinate(value) === null;
  return (
    <label className="tools-field">
      {label}
      <input
        className="tools-input"
        type="text"
        autoComplete="off"
        spellCheck={false}
        value={value}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        onFocus={selectOnFocus}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

/**
 * Par de campos X y Z (texto; se leen con parseCoordinate).
 * @param {{ x: string, z: string, onChange: (field: 'x'|'z', value: string) => void, describedBy?: string }} props
 */
export default function CoordFields({ x, z, onChange, describedBy }) {
  return (
    <div className="tools-xy">
      <CoordField label="X" value={x} onChange={(v) => onChange('x', v)} describedBy={describedBy} />
      <CoordField label="Z" value={z} onChange={(v) => onChange('z', v)} describedBy={describedBy} />
    </div>
  );
}
