/**
 * Reading a built `tokens.css` as data: what each `:root` declares outside any `@media`, and which
 * custom properties `@property` registers.
 */

export interface Registration {
  readonly initialValue: string
  readonly syntax: string
}

const withoutComments = (css: string): string => css.replaceAll(/\/\*[\s\S]*?\*\//g, '')

/**
 * The custom property a statement declares, with its text on one line.
 */
const customProperty = (statement: string): readonly [string, string] | undefined => {
  const match = /^(--[\w-]+)\s*:\s*([\s\S]+)$/.exec(statement.trim())
  return match ? [match[1]!, match[2]!.replaceAll(/\s+/g, ' ')] : undefined
}

const isPlainRoot = (open: readonly string[]): boolean =>
  open.at(-1) === ':root' && open.every((block) => !block.startsWith('@media'))

/**
 * Every custom property a `:root` rule declares outside an `@media`, with its declared text. A name
 * declared twice keeps its last value, as the cascade does for two rules of one specificity.
 */
export function rootDeclarations(css: string): Map<string, string> {
  const declared = new Map<string, string>()
  const open: string[] = []
  for (const [, text = '', end] of withoutComments(css).matchAll(/([^;{}]*)([;{}])/g)) {
    const declaration = end === ';' && isPlainRoot(open) ? customProperty(text) : undefined
    if (declaration) declared.set(...declaration)
    if (end === '{') open.push(text.trim())
    else if (end === '}') open.pop()
  }
  return declared
}

/**
 * Every `@property` rule of a stylesheet, by the name it registers.
 */
export function registrations(css: string): Map<string, Registration> {
  const found = new Map<string, Registration>()
  for (const match of withoutComments(css).matchAll(/@property\s+(--[\w-]+)\s*\{([^}]*)\}/g)) {
    const read = (descriptor: string): string =>
      new RegExp(String.raw`${descriptor}:\s*([^;]+);`).exec(match[2]!)?.[1]?.trim() ?? ''
    found.set(match[1]!, {
      initialValue: read('initial-value'),
      syntax: read('syntax').replaceAll(/["']/g, ''),
    })
  }
  return found
}

export interface PlacedDeclaration {
  /**
   * The preludes of the blocks the declaration sits in, outermost first.
   */
  readonly blocks: readonly string[]
  readonly property: string
  readonly value: string
}

/**
 * Every declaration of a stylesheet, custom property or not, with the blocks it sits in.
 */
export function placedDeclarations(css: string): PlacedDeclaration[] {
  const found: PlacedDeclaration[] = []
  const open: string[] = []
  for (const [, text = '', end] of withoutComments(css).matchAll(/([^;{}]*)([;{}])/g)) {
    const declaration = /^([\w-]+)\s*:\s*([\s\S]+)$/.exec(text.trim())
    // A rule's last declaration may leave its semicolon out.
    if (end !== '{' && declaration) {
      const value = declaration[2]!.replaceAll(/\s+/g, ' ')
      found.push({ blocks: [...open], property: declaration[1]!, value })
    }
    if (end === '{') open.push(text.trim())
    else if (end === '}') open.pop()
  }
  return found
}
