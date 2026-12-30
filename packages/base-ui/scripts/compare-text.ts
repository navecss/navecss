/**
 * Orders by code unit, never by locale: the order of a generated file must not depend on the
 * machine that writes it.
 */
export const compareText = (a: string, b: string): number => {
  if (a === b) return 0
  return a < b ? -1 : 1
}
