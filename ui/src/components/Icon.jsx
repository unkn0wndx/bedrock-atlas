// Iconos de trazo tomados de docs/design/canvas/. Siempre decorativos (aria-hidden):
// el texto del botón o su aria-label dice qué hace.


const PATHS = {
  logo: ['M12 2l9 5v10l-9 5-9-5V7z', 'M3 7l9 5 9-5M12 12v10'],
  home: ['M4 11l8-7 8 7v9H4zM10 20v-6h4v6'],
  guide: ['M5 4h14v16H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h12M9 8h6'],
  back: ['M15 5l-7 7 7 7'],
  search: ['M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4 4'],
  arrowRight: ['M5 12h14M13 6l6 6-6 6'],
  map: ['M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14'],
  worlds: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z'],
  backups: ['M7 18a4.5 4.5 0 0 1-.8-8.9A6 6 0 0 1 17.7 8 4.5 4.5 0 0 1 17 18M12 12v7M9 15l3-3 3 3'],
  settings: ['M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4'],
  chevronsUpDown: ['M8 9l4-4 4 4M8 15l4 4 4-4'],
  monitor: ['M4 4h16v12H4zM8 20h8M12 16v4'],
  plus: ['M12 5v14M5 12h14'],
  close: ['M6 6l12 12M18 6L6 18'],
  check: ['M5 12l5 5 9-10'],
  warning: ['M12 3l10 18H2zM12 10v5M12 18h.01'],
  copy: ['M9 9h11v11H9zM5 15H4V4h11v1'],
  more: ['M5 11.5a.5.5 0 1 0 0 1 .5.5 0 0 0 0-1zM12 11.5a.5.5 0 1 0 0 1 .5.5 0 0 0 0-1zM19 11.5a.5.5 0 1 0 0 1 .5.5 0 0 0 0-1z'],
  edit: ['M4 20l1-5L16 4l4 4L9 19zM13.5 6.5l4 4'],
  trash: ['M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13'],
};

const ROUND_JOIN = new Set(['logo']);

/**
 * @param {{ name: keyof typeof PATHS, size?: number, strokeWidth?: number, color?: string, className?: string, style?: object }} props
 */
export default function Icon({ name, size = 18, strokeWidth = 1.8, color = 'currentColor', className, style }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinejoin={ROUND_JOIN.has(name) ? 'round' : undefined}
      aria-hidden="true"
      focusable="false"
      className={className}
      style={style}
    >
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
