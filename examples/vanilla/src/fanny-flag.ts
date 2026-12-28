/** True when the example may start Fanny. Defaults off outside Vite DEV. */
export function isFannyEnabled(
  search = typeof location === 'undefined' ? '' : location.search,
  viteDev = Boolean(import.meta.env.DEV),
): boolean {
  const flag = new URLSearchParams(search).get('fanny');
  if (flag === '0') return false;
  if (flag === '1') return true;
  return viteDev;
}
