// Teclas, clics y gestos: la página "Teclado, ratón y gestos" de la Guía. Solo datos. Si cambia
// lo que hace una tecla o un gesto, se cambia aquí en el mismo commit (AGENTS.md).

/**
 * @typedef {{ keys?: string[], on?: string, does: string }} Control
 *   keys: las teclas, cada una en su recuadro; on: el clic o el gesto, con palabras
 * @typedef {{ id: string, title: string, note?: string, touch?: boolean, items: Control[] }} ControlGroup
 *   touch: true si es con los dedos (en el teléfono va primero)
 */

/** @type {readonly ControlGroup[]} */
export const CONTROL_GROUPS = Object.freeze([
  {
    id: 'touch',
    title: 'Con el dedo, en el mapa',
    touch: true,
    items: [
      { on: 'Un dedo', does: 'Mueve el mapa' },
      { on: 'Dos dedos', does: 'Acercan y alejan' },
      { on: 'Doble toque', does: 'Acerca en ese punto' },
      { on: 'Un toque', does: 'Elige lo que toques' },
      { on: 'Dejar el dedo quieto', does: 'Abre el menú de ese punto' },
      { on: 'Panel de abajo', does: 'Toca su orilla de arriba o arrástrala para subirlo o bajarlo' },
      { on: 'Atrás del teléfono', does: 'Cierra lo último que abriste o vuelve a donde estabas' },
    ],
  },
  {
    id: 'mouse',
    title: 'Con el ratón, en el mapa',
    items: [
      { on: 'Arrastrar', does: 'Mueve el mapa' },
      { on: 'Rueda', does: 'Acerca y aleja donde esté el puntero' },
      { on: 'Doble clic', does: 'Acerca en ese punto' },
      { on: 'Clic', does: 'Elige una estructura o un marcador; en un número, se acerca' },
      { on: 'Clic derecho', does: 'Abre el menú de ese punto' },
      { on: 'Arrastrar un punto', does: 'Lo mueve, mientras mides' },
    ],
  },
  {
    id: 'home',
    title: 'Teclado, en Inicio',
    items: [
      { keys: ['1', '…', '9'], does: 'Abren la barra rápida, si no estás escribiendo' },
      { keys: ['Enter'], does: 'En el buscador, abre el primer resultado' },
      { keys: ['↓', '↑'], does: 'En el buscador, recorren los resultados' },
      { keys: ['Esc'], does: 'Borra lo que buscaste' },
    ],
  },
  {
    id: 'map',
    title: 'Teclado, en el mapa',
    note: 'Con el foco en el mapa: haz clic en él, o llega con Tab.',
    items: [
      { keys: ['↑', '↓', '←', '→'], does: 'Mueven el mapa' },
      { keys: ['+', '-'], does: 'Acercan y alejan' },
      { keys: ['Inicio'], does: 'Centra el spawn (en algunos teclados dice Home)' },
      { keys: ['Enter'], does: 'Pone el centro del mapa si una herramienta espera un punto' },
      { keys: ['Esc'], does: 'Cierra el menú o la herramienta, o quita lo elegido' },
    ],
  },
  {
    id: 'pins',
    title: 'Teclado, en los íconos del mapa',
    items: [
      { keys: ['Tab'], does: 'Entra a los íconos y sale de ellos' },
      { keys: ['↑', '↓', '←', '→'], does: 'Pasan al ícono más cercano de ese lado' },
      { keys: ['Enter'], does: 'Elige el ícono, o acerca un grupo' },
    ],
  },
  {
    id: 'app',
    title: 'Teclado, en toda la app',
    items: [
      { keys: ['Tab'], does: 'Pasa al siguiente botón o campo; con Mayús, al anterior' },
      { keys: ['Enter'], does: 'Usa el botón que tiene el marco' },
      { keys: ['Esc'], does: 'Cierra el diálogo o el menú abierto' },
      { keys: ['↑', '↓'], does: 'Recorren las opciones de un menú; Inicio y Fin van a la primera y la última' },
    ],
  },
]);
