/**
 * Reads one section of a README the way the tests need it: its text with every run of whitespace
 * folded, so a sentence matches however it is wrapped, and its fenced blocks verbatim.
 */
export interface ReadmeSection {
  readonly prose: string
  fence(language: 'js' | 'json'): string
}

/**
 * The section under `heading`, a whole heading line, up to the next heading of its level or a
 * higher one.
 */
export function readmeSection(readme: string, heading: string): ReadmeSection {
  const start = readme.indexOf(`\n${heading}\n`)
  if (start === -1) throw new Error(`the README has no section "${heading}"`)
  const level = heading.indexOf(' ')
  const body = readme.slice(start + heading.length + 2)
  const end = body.search(new RegExp(`^#{1,${level}} `, 'm'))
  const text = end === -1 ? body : body.slice(0, end)
  return {
    prose: text.replaceAll(/\s+/g, ' '),
    fence(language) {
      const fences = text
        .matchAll(new RegExp(`\`\`\`${language}\\n([\\s\\S]*?)\`\`\``, 'g'))
        .toArray()
      if (fences.length !== 1) {
        throw new Error(`"${heading}" holds ${fences.length} ${language} fences, not one`)
      }
      return fences[0]![1]!
    },
  }
}
