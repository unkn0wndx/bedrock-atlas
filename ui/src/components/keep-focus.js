// Un botón que desaparece al tocarlo ("Quitar todo", "Ver 5 más") deja el foco en ningún lado:
// quien usa teclado o lector de pantalla vuelve al principio. Aquí pasa a algo de su sección.

/**
 * Se llama en el onClick, antes o después de cambiar el estado.
 * @param {{ currentTarget: Element }} event
 * @param {string} [box]     la sección del botón
 * @param {string} [target]  a dónde va el foco dentro de ella: su título, si no se dice otra cosa
 */
export function keepFocus(event, box = 'section', target = 'h2, h3') {
  const section = event.currentTarget.closest(box);
  requestAnimationFrame(() => {
    if (document.activeElement && document.activeElement !== document.body) return;
    const el = section?.isConnected ? section.querySelector(target) : null;
    if (!el) return;
    if (/^H\d$/.test(el.tagName)) el.tabIndex = -1;
    el.focus({ preventScroll: true });
  });
}
