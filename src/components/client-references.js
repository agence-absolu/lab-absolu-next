const strip = document.querySelector('.client-strip');
const button = strip?.querySelector('button[aria-controls]');
if (strip && button) {
  const quote = document.getElementById(button.getAttribute('aria-controls'));
  let drag = null;
  let suppressClick = false;
  function show(visible) {
    quote.hidden = !visible;
    button.setAttribute('aria-expanded', String(visible));
  }
  function finish() {
    if (!drag) return;
    suppressClick = drag.moved;
    drag = null;
    strip.classList.remove('is-dragging');
  }
  strip.addEventListener('pointerdown', event => {
    suppressClick = false;
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, start: strip.scrollLeft, moved: false };
  });
  strip.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    const distance = event.clientX - drag.x;
    if (!drag.moved && Math.abs(distance) < 5) return;
    if (!drag.moved) {
      drag.moved = true;
      strip.setPointerCapture(event.pointerId);
      strip.classList.add('is-dragging');
      show(false);
    }
    strip.scrollLeft = drag.start - distance;
  });
  strip.addEventListener('pointerup', finish);
  strip.addEventListener('pointercancel', finish);
  strip.addEventListener('pointerleave', () => { if (!drag?.moved) finish(); });
  strip.addEventListener('keydown', event => {
    if (event.key === 'Escape') show(false);
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    show(false);
    strip.scrollBy({ left: event.key === 'ArrowRight' ? 170 : -170 });
  });
  button.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse' && !drag?.moved) show(true);
  });
  button.addEventListener('pointerleave', () => show(false));
  button.addEventListener('focus', () => { if (button.matches(':focus-visible')) show(true); });
  button.addEventListener('blur', () => show(false));
  button.addEventListener('click', event => {
    if (suppressClick) return;
    if (event.detail === 0) show(quote.hidden);
  });
}
export {};
