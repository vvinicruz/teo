/**
 * se o aparelho está com internet: no navegador, navigator.onLine.
 * no celular não há esse dado sem outra biblioteca, então devolve undefined (não sabemos).
 */
export function isOnline(): boolean | undefined {
  if (typeof navigator === 'undefined' || typeof navigator.onLine !== 'boolean') return undefined;
  return navigator.onLine;
}
