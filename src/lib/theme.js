import { useEffect, useState } from 'react';

// Dark is the default; light is opt-in and stored. The initial value is read off the
// <html> element rather than from localStorage, because the inline script in index.html
// has already applied the stored choice before React mounts -- reading storage again
// here would just be a second source of truth that can disagree during a rename.
const current = () => (document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark');

// This hook has two consumers -- the Settings toggle and the <Toaster> in App, which needs
// the theme to colour toasts to match. Two useState copies would desync the moment one of
// them toggled, so a change broadcasts and every instance re-reads the DOM.
const EVENT = 'themechange';

export function useTheme() {
  const [theme, setTheme] = useState(current);

  useEffect(() => {
    const sync = () => setTheme(current());
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, []);

  const toggle = () => {
    const next = current() === 'dark' ? 'light' : 'dark';
    // Dark carries no attribute: it is what the stylesheet defaults to, so removing the
    // attribute and setting data-theme="dark" would be the same paint with more state.
    if (next === 'light') document.documentElement.setAttribute('data-theme', 'light');
    else document.documentElement.removeAttribute('data-theme');
    try {
      localStorage.setItem('theme', next);
    } catch {
      // Private mode rejects writes. The toggle still works for this session.
    }
    window.dispatchEvent(new Event(EVENT));
  };

  return [theme, toggle];
}
