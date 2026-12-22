// Interruptor sí/no. Se nombra con el texto visible de su fila (labelledBy) o con `label`.

/**
 * @param {{ checked: boolean, onChange: (next: boolean) => void, labelledBy?: string, describedBy?: string, label?: string, disabled?: boolean }} props
 */
export default function Switch({ checked, onChange, labelledBy, describedBy, label, disabled = false }) {
  return (
    <button
      type="button"
      role="switch"
      className="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      aria-label={labelledBy ? undefined : label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      <span className="switch-knob" />
    </button>
  );
}
