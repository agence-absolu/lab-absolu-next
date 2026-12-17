let controller;

export function useHomepageScroll(instance) {
  controller = instance;
  return () => { controller = undefined; };
}

/** Bloque ou rend le défilement lissé de la page. */
export function lockHomepageScroll(locked) {
  if (locked) controller?.stop();
  else controller?.start();
}

export function jumpToHomepagePosition(top) {
  if (controller) {
    controller.resize();
    controller.scrollTo(top, { immediate: true });
  } else {
    window.scrollTo({ top, behavior: 'instant' });
  }
}
