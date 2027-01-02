/**
 * How the token atoms are written: by hand, as plain text, in a file that nothing has to be built
 * for (the build of `@navecss/tokens` loads it first), and with the names `cx()` ships.
 */
import path from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

import { CORE_ROOT, readText } from './helpers/token-atoms.ts'

const SRC = path.join(CORE_ROOT, 'src')
const TOKEN_ATOMS_FILE = path.join(SRC, 'token-atoms.ts')
const ATOM_NAMES_FILE = path.join(SRC, 'atom-names.ts')
const source = (): string => readText('packages/core/src/token-atoms.ts')
const names = readText('packages/core/src/atom-names.ts')

/**
 * The imports that are left when the types are erased, and every value that is not plain text.
 */
function problemsIn(text: string): string[] {
  const erased = ts.transpileModule(text, {
    compilerOptions: { module: ts.ModuleKind.ESNext, verbatimModuleSyntax: true },
  }).outputText
  const problems = erased.split('\n').filter((line) => /\bimport\b|\brequire\(/.test(line))
  const visit = (node: ts.Node): void => {
    if (ts.isPropertyAssignment(node)) {
      const { initializer, name } = node
      if (!ts.isStringLiteral(initializer) && !ts.isObjectLiteralExpression(initializer)) {
        problems.push(`${name.getText()}: ${initializer.getText()}`)
      }
      if (ts.isComputedPropertyName(name)) problems.push(name.getText())
    }
    if (ts.isSpreadAssignment(node)) problems.push(node.getText())
    ts.forEachChild(node, visit)
  }
  visit(ts.createSourceFile('token-atoms.ts', text, ts.ScriptTarget.ESNext, true))
  return problems
}

/**
 * The type errors of core's atoms with some files replaced, as `file: message`.
 */
function typeErrors(replaced: Readonly<Record<string, string>>): string[] {
  const { options } = ts.parseJsonConfigFileContent(
    ts.readConfigFile(path.join(CORE_ROOT, 'tsconfig.json'), (file) => ts.sys.readFile(file))
      .config,
    ts.sys,
    CORE_ROOT,
  )
  const host = ts.createCompilerHost(options)
  host.readFile = (file) => replaced[path.normalize(file)] ?? ts.sys.readFile(file)
  const program = ts.createProgram([path.join(SRC, 'atoms.ts')], options, host)
  return ts
    .getPreEmitDiagnostics(program)
    .map(
      ({ file, messageText }) =>
        `${path.basename(file?.fileName ?? '')}: ${ts.flattenDiagnosticMessageText(messageText, ' ')}`,
    )
}

describe('AC-token-atoms-06: the token atoms are plain data, and their names are in both files', () => {
  it('AC-token-atoms-06: nothing is imported at run time, and no value is put together', () => {
    expect(source()).toContain('var(--nave-')
    expect(problemsIn(source())).toEqual([])
  })

  it('AC-token-atoms-06: an import of a value and a value from a template are both found', () => {
    const imported = `import { media } from '@navecss/tokens/breakpoints'\n${source()}\nexport const m = media\n`
    const interpolated = source().replace(
      "'var(--nave-spacing-content-xs)'",
      () => '`var(${name})`',
    )

    expect(problemsIn(imported)).toEqual([expect.stringContaining('@navecss/tokens/breakpoints')])
    expect(problemsIn(interpolated)).toEqual(['gap: `var(${name})`'])
  })

  it('AC-token-atoms-06: the type check passes, and fails on a name that one of the two files lacks', () => {
    const withoutAtom = source().replace(/^ {2}fontSizeSm: \{[\s\S]*?^ {2}\},\n/m, '')
    const withoutName = names.replace("  'fontSizeSm',\n", '')
    expect(withoutAtom).not.toBe(source())
    expect(withoutName).not.toBe(names)

    expect(typeErrors({})).toEqual([])
    expect(typeErrors({ [TOKEN_ATOMS_FILE]: withoutAtom }).join('\n')).toContain('fontSizeSm')
    expect(typeErrors({ [ATOM_NAMES_FILE]: withoutName }).join('\n')).toContain('fontSizeSm')
  })
})
