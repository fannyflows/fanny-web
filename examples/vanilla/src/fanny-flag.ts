/** True when the example may start Fanny. Defaults off outside Vite DEV. */
export function isFannyEnabled(
  search = typeof location === 'undefined' ? '' : location.search,
  viteDev = Boolean(import.meta.env.DEV),
  demo = import.meta.env.MODE === 'demo',
): boolean {
  const flag = new URLSearchParams(search).get('fanny');
  if (flag === '0') return false;
  if (flag === '1') return true;
  return viteDev || demo;
}

/** True for the public static demo build (`vite build --mode demo`). */
export function isDemoBuild(
  mode = typeof import.meta.env.MODE === 'string' ? import.meta.env.MODE : '',
): boolean {
  return mode === 'demo';
}
