/**
 * The note `build` and `validate` print for the properties a source does not declare and that only
 * built-in token atoms read. It never changes an exit code.
 */

/**
 * The note as lines, none when nothing is missing. Pass it the `undeclaredAtomTokens` field of a
 * `build()` result. The wording is for people to read and may change in any release; to decide
 * what to do, read the field itself.
 */
export function formatUndeclaredAtomTokens(
  undeclared: Readonly<Record<string, readonly string[]>>,
): string[] {
  const entries = Object.entries(undeclared)
  if (entries.length === 0) return []
  return [
    `Note: ${entries.length} name(s) that only Nave's token atoms read are not declared. ` +
      'That is fine unless the project uses one of the atoms below: without its name, that atom ' +
      'leaves its CSS property unset.',
    ...entries.map(([property, atoms]) => `  ${property}: ${atoms.join(', ')}`),
  ]
}
