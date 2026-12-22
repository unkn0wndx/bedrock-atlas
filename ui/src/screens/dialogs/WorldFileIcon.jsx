// Iconos de trazo para exportar e importar un mundo, con el mismo estilo que components/Icon.jsx.
// Siempre decorativos (aria-hidden): el texto del botón dice qué hace.

const PATHS = {
  import: ['M12 4v11M7 10l5 5 5-5M5 20h14'],
  export: ['M12 15V4M7 9l5-5 5 5M5 20h14'],
  file: ['M14 3H6v18h12V7zM14 3v4h4M9 13h6M9 17h4'],
};

/** @param {{ name: keyof typeof PATHS, size?: number, strokeWidth?: number, className?: string }} props */
export default function WorldFileIcon({ name, size = 18, strokeWidth = 1.8, className }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
