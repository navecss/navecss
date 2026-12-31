/**
 * Orders two strings by UTF-16 code unit, which is the same on every machine, where
 * `localeCompare` follows the locale data of the machine it runs on.
 */
export function compareText(a: string, b: string): number {
  if (a === b) return 0
  return a < b ? -1 : 1
}
