/**
 * Orders two strings by UTF-16 code unit, which is the same on every machine, where
 * `localeCompare` follows the locale data of the machine it runs on.
 */
export function compareCodeUnits(a, b) {
  if (a < b) return -1
  return a > b ? 1 : 0
}
