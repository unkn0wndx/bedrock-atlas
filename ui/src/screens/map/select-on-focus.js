/**
 * onFocus de un campo de coordenadas: deja elegido el número para escribir otro encima. Va en
 * el cuadro siguiente porque el clic que enfoca pone el cursor después. Si solo hay un signo
 * (el botón «±» con el campo vacío), no: escribir lo borraría.
 */
export function selectOnFocus(e) {
  const input = e.currentTarget;
  requestAnimationFrame(() => {
    if (document.activeElement === input && input.value !== '-') input.select();
  });
}
