/**
 * Minimal navigation transition helper: binds view-transition-name only to the
 * clicked article title so lists don't fade out of sync.
 */
let bound = false;

export const initSiteMotion = (): void => {
  if (bound) return;
  bound = true;

  document.addEventListener('astro:before-preparation', (event: Event) => {
    const navEvent = event as unknown as { sourceElement?: Element };
    document.querySelectorAll<HTMLElement>('[data-vt-title]').forEach((title) => {
      title.style.removeProperty('view-transition-name');
    });
    const clickedTitle = navEvent.sourceElement
      ?.closest('[data-post-card], .writing-row')
      ?.querySelector<HTMLElement>('[data-vt-title]');
    if (clickedTitle?.dataset.vtTitle) {
      clickedTitle.style.setProperty('view-transition-name', clickedTitle.dataset.vtTitle);
    }
  });
};
