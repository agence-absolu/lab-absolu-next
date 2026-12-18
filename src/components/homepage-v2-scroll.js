let controller;

export function useHomepageScroll(instance) {
  controller = instance;
  return () => { controller = undefined; };
}

export function jumpToHomepagePosition(top) {
  if (controller) {
    controller.resize();
    controller.scrollTo(top, { immediate: true });
  } else {
    window.scrollTo({ top, behavior: 'instant' });
  }
}
