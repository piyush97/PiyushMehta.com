(() => {
  const asked = new URLSearchParams(location.search).get('theme');
  const light =
    asked === 'light' || (asked !== 'dark' && matchMedia('(prefers-color-scheme: light)').matches);
  const root = document.documentElement;
  root.classList.add(light ? 'professional-light' : 'professional-dark');
  if (light) root.classList.add('light');
  root.style.colorScheme = light ? 'light' : 'dark';
})();
