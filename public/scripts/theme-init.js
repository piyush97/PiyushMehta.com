(() => {
  const normalizeTheme = (value) => {
    if (value === 'light' || value === 'professional-light') return 'light';
    if (value === 'dark' || value === 'professional-dark') return 'dark';
    return undefined;
  };

  const applyTheme = () => {
    let saved;
    try {
      saved = normalizeTheme(localStorage.getItem('theme'));
    } catch {}
    const theme =
      saved ||
      (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', theme);
  };

  applyTheme();
  if (document.documentElement.dataset.themeInitBound !== 'true') {
    document.documentElement.dataset.themeInitBound = 'true';
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
    document.addEventListener('astro:after-swap', applyTheme);
  }
})();
