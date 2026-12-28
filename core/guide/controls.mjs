// Teclas, clics y gestos: la página "Teclado, ratón y gestos" de la Guía. Solo datos. Si cambia
// lo que hace una tecla o un gesto, se cambia aquí en el mismo commit (AGENTS.md).

import { perLanguage, t } from '../i18n/index.mjs';

/**
 * @typedef {{ keys?: string[], on?: string, does: string }} Control
 *   keys: las teclas, cada una en su recuadro; on: el clic o el gesto, con palabras
 * @typedef {{ id: string, title: string, note?: string, touch?: boolean, items: Control[] }} ControlGroup
 *   touch: true si es con los dedos (en el teléfono va primero)
 */

/** @type {() => readonly ControlGroup[]} */
export const CONTROL_GROUPS = perLanguage(() => Object.freeze([
  {
    id: 'touch',
    title: t('Con el dedo, en el mapa'),
    touch: true,
    items: [
      { on: t('Un dedo'), does: t('Mueve el mapa') },
      { on: t('Dos dedos'), does: t('Acercan y alejan') },
      { on: t('Doble toque'), does: t('Acerca en ese punto') },
      { on: t('Un toque'), does: t('Elige lo que toques') },
      { on: t('Dejar el dedo quieto'), does: t('Abre el menú de ese punto') },
      { on: t('Panel de abajo'), does: t('Toca su orilla de arriba o arrástrala para subirlo o bajarlo') },
      { on: t('Atrás del teléfono'), does: t('Cierra lo último que abriste o vuelve a donde estabas') },
    ],
  },
  {
    id: 'mouse',
    title: t('Con el ratón, en el mapa'),
    items: [
      { on: t('Arrastrar'), does: t('Mueve el mapa') },
      { on: t('Rueda'), does: t('Acerca y aleja donde esté el puntero') },
      { on: t('Doble clic'), does: t('Acerca en ese punto') },
      { on: t('Clic'), does: t('Elige una estructura o un marcador; en un número, se acerca') },
      { on: t('Clic derecho'), does: t('Abre el menú de ese punto') },
      { on: t('Arrastrar un punto'), does: t('Lo mueve, mientras mides') },
    ],
  },
  {
    id: 'home',
    title: t('Teclado, en Inicio'),
    items: [
      { keys: ['1', '…', '9'], does: t('Abren la barra rápida, si no estás escribiendo') },
      { keys: [t('Enter||tecla')], does: t('En el buscador, abre el primer resultado') },
      { keys: ['↓', '↑'], does: t('En el buscador, recorren los resultados') },
      { keys: [t('Esc')], does: t('Borra lo que buscaste') },
      { keys: [t('Ctrl'), 'F'], does: t('Lleva al buscador') },
    ],
  },
  {
    id: 'map',
    title: t('Teclado, en el mapa'),
    note: t('Con el foco en el mapa: haz clic en él, o llega con Tab.'),
    items: [
      { keys: ['↑', '↓', '←', '→'], does: t('Mueven el mapa') },
      { keys: ['+', '-'], does: t('Acercan y alejan') },
      { keys: [t('Inicio')], does: t('Centra el spawn (en algunos teclados dice Home)') },
      { keys: [t('Enter||tecla')], does: t('Pone el centro del mapa si una herramienta espera un punto') },
      { keys: [t('Esc')], does: t('Cierra el menú o la herramienta, o quita lo elegido') },
      { keys: [t('Ctrl'), 'F'], does: t('Lleva al buscador del mapa') },
    ],
  },
  {
    id: 'pins',
    title: t('Teclado, en los íconos del mapa'),
    items: [
      { keys: [t('Tab||tecla')], does: t('Entra a los íconos y sale de ellos') },
      { keys: ['↑', '↓', '←', '→'], does: t('Pasan al ícono más cercano de ese lado') },
      { keys: [t('Enter||tecla')], does: t('Elige el ícono y pasa a su panel, o acerca un grupo') },
      { keys: [t('Esc')], does: t('En el panel, regresa al ícono') },
    ],
  },
  {
    id: 'pick',
    title: t('Al marcar varias'),
    items: [
      { on: t('Clic o un toque'), does: t('Elige la estructura, o la suelta si ya estaba elegida') },
      { on: t('Mayús y arrastrar'), does: t('Encierra varias en un recuadro. También abre la herramienta') },
      { on: t('Arrastrar, con «Elegir» encendido'), does: t('Lo mismo, con el dedo o el ratón') },
      { on: t('Dos dedos'), does: t('Mueven y acercan el mapa, sin elegir') },
      { keys: [t('Ctrl'), 'A'], does: t('Elige todas las que se ven') },
      { keys: [t('Espacio||tecla')], does: t('Elige o suelta el ícono que tiene el marco') },
      { keys: [t('Esc')], does: t('Suelta las elegidas. Otra vez, cierra la herramienta') },
    ],
  },
  {
    id: 'zones',
    title: t('Al dibujar una zona'),
    items: [
      { on: t('Arrastrar'), does: t('Dibuja el círculo o el rectángulo') },
      { on: t('Dos dedos'), does: t('Mueven y acercan el mapa, sin dibujar') },
      { on: t('Arrastrar con el botón de en medio'), does: t('Mueve el mapa, con el ratón') },
      { on: t('Doble clic'), does: t('Termina la forma libre') },
      { on: t('Toca el mapa'), does: t('Lleva ahí la medida del juego que elegiste') },
      { keys: ['↑', '↓', '←', '→'], does: t('Mueven el punto que tenga el foco') },
      { keys: [t('Supr||tecla')], does: t('Quita la esquina elegida, en la forma libre') },
      { keys: [t('Retroceso||tecla')], does: t('Deshace lo último que dibujaste') },
      { keys: [t('Enter||tecla')], does: t('Guarda la zona') },
      { keys: [t('Esc')], does: t('Quita lo que dibujaste. Otra vez, cierra la herramienta') },
    ],
  },
  {
    id: 'app',
    title: t('Teclado, en toda la app'),
    items: [
      { keys: [t('Tab||tecla')], does: t('Pasa al siguiente botón o campo; con Mayús, al anterior') },
      { keys: [t('Enter||tecla')], does: t('Usa el botón que tiene el marco') },
      { keys: [t('Esc')], does: t('Cierra el diálogo o el menú abierto. Si escribiste algo, pregunta antes') },
      { keys: ['↑', '↓'], does: t('Recorren las opciones de un menú; Inicio y Fin van a la primera y la última') },
      { keys: [t('Ctrl'), '+'], does: t('En la PC, agranda toda la app') },
      { keys: [t('Ctrl'), '-'], does: t('En la PC, la hace más chica') },
      { keys: [t('Ctrl'), '0'], does: t('En la PC, regresa al tamaño normal') },
    ],
  },
]));
