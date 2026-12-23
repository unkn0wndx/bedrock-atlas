/**
 * onFocus de un campo de coordenadas: deja elegido el número para escribir otro encima. Va en
 * el cuadro siguiente porque el clic que enfoca pone el cursor después.
 */
export function selectOnFocus(e) {
  const input = e.currentTarget;
  requestAnimationFrame(() => {
    if (document.activeElement === input) input.select();
  });
}
