import { readable } from 'svelte/store';

export const studentCourseClock = readable(0, (set) => {
  if (typeof window === 'undefined') return;

  const refresh = () => set(Date.now());
  refresh();
  const timer = window.setInterval(refresh, 30_000);
  window.addEventListener('focus', refresh);
  window.addEventListener('pageshow', refresh);
  document.addEventListener('visibilitychange', refresh);

  return () => {
    window.clearInterval(timer);
    window.removeEventListener('focus', refresh);
    window.removeEventListener('pageshow', refresh);
    document.removeEventListener('visibilitychange', refresh);
  };
});
