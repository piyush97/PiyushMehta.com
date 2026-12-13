(() => {
  const applyTheme = () => {
    let savedTheme;
    try {
      savedTheme = localStorage.getItem('theme');
    } catch {}
    if (!['professional-light', 'professional-dark'].includes(savedTheme)) savedTheme = undefined;
    const preferredTheme =
      savedTheme ||
      (window.matchMedia('(prefers-color-scheme: light)').matches
        ? 'professional-light'
        : 'professional-dark');
    const colorScheme = preferredTheme === 'professional-light' ? 'light' : 'dark';
    document.documentElement.classList.remove(
      'professional-dark',
      'professional-light',
      'light',
      'dark',
    );
    document.documentElement.classList.add(preferredTheme);
    document.documentElement.style.colorScheme = colorScheme;
    document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', colorScheme);
    if (preferredTheme === 'professional-light') {
      document.documentElement.classList.add('light');
    }
  };

  applyTheme();
  if (document.documentElement.dataset.themeInitBound !== 'true') {
    document.documentElement.dataset.themeInitBound = 'true';
    window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', applyTheme);
    document.addEventListener('astro:after-swap', () => {
      applyTheme();
      // Entrance animations (e.g. nav slide-in) are for first load only.
      document.documentElement.dataset.navigated = '';
    });
  }
})();
