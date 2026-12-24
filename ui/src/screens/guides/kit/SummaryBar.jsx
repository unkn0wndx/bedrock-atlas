// La respuesta en un renglón, a la vista mientras eliges: la completa queda más abajo y el botón
// lleva a ella. Al llegar, se queda en su lugar.

/**
 * @param {{ text: string, button: string, target: import('react').RefObject<HTMLElement|null> }} props
 *   target: el título de la respuesta, con tabIndex={-1}
 */
export default function SummaryBar({ text, button, target }) {
  function show() {
    target.current?.closest('.guide-card')?.scrollIntoView({ block: 'start' });
    target.current?.focus({ preventScroll: true });
  }
  return (
    <div className="guide-summary">
      <span role="status">{text}</span>
      <button type="button" className="btn btn-sm" onClick={show}>
        {button}
      </button>
    </div>
  );
}
