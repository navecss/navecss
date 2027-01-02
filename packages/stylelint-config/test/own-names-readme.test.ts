/**
 * AC-consumer-constraints-50 covers: R27. The packed README's section on a project's own custom
 * property names: its config runs as printed, on the stylelint this repository installs, and each
 * thing the section states holds.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { packTarball } from './helpers/pack.ts'
import { type ReadmeSection, readmeSection } from './helpers/readme.ts'
import { type ScratchProject, scratchProject } from './helpers/scratch-project.ts'

const STYLELINT_RULE = 'no-unknown-custom-properties'
const NAVE_RULE = '@navecss/declared-custom-properties'
const TOKENS_CSS = path.resolve(import.meta.dirname, '../../tokens/dist/tokens.css')

const shared: { project?: ScratchProject } = {}

const readme = (): string => packTarball().read('package/README.md')
const section = (): ReadmeSection =>
  readmeSection(readme(), '## Checking your own custom property names')

interface OwnNamesConfig {
  readonly referenceFiles: readonly string[]
}

const fenceConfig = (): OwnNamesConfig => JSON.parse(section().fence('json')) as OwnNamesConfig

/**
 * Writes the fence's config with other `referenceFiles`, and returns its file name.
 */
function configListing(name: string, referenceFiles: readonly string[]): string {
  const file = `${name}.json`
  shared.project!.write(file, JSON.stringify({ ...fenceConfig(), referenceFiles }))
  return file
}

const lint = (configFile: string, css: string): Promise<string[]> =>
  shared.project!.rulesReported(configFile, css)

const using = (value: string): string => `.a { width: ${value}; }`

/**
 * A rule that reads a name the built token stylesheet declares.
 */
function usingDeclaredNaveName(): string {
  const name = /^\s*(--nave-[a-z0-9-]+):/m.exec(readFileSync(TOKENS_CSS, 'utf8'))?.[1]
  if (!name) throw new Error('the built tokens.css declares no --nave- custom property')
  return using(`var(${name})`)
}

beforeAll(() => {
  shared.project = scratchProject()
  shared.project.write('src/tokens.css', ':root { --app-gold: gold; }\n')
  shared.project.write('src/imported.css', ':root { --app-imported: gold; }\n')
  shared.project.write('src/importing.css', "@import './imported.css';\n")
  shared.project.write('src/runtime.css', ':root { --anchor-width: auto; }\n')
})

afterAll(() => {
  shared.project?.remove()
})

describe('AC-consumer-constraints-50 covers: R27 (the README on checking your own names)', () => {
  /**
   * The README's config in the two forms it gives, each written as the project's own config file.
   */
  const FORMS: readonly (readonly [string, () => string])[] = [
    [
      'the JSON fence, verbatim',
      () => {
        shared.project!.write('.stylelintrc.json', section().fence('json'))
        return '.stylelintrc.json'
      },
    ],
    [
      'a JavaScript config with the expression the README gives as the first path',
      () => {
        const expression = /`(fileURLToPath\([^`]+\))`/.exec(section().prose)?.[1]
        if (!expression) throw new Error('the section gives no fileURLToPath() expression')
        expect(section().prose).toContain('import `fileURLToPath` from `node:url`')
        const { referenceFiles, ...rest } = fenceConfig()
        const own = referenceFiles.slice(1).map((file) => JSON.stringify(file))
        const files = [expression, ...own].join(', ')
        shared.project!.write(
          'stylelint.config.mjs',
          `import { fileURLToPath } from 'node:url'
export default { ...${JSON.stringify(rest)}, referenceFiles: [${files}] }
`,
        )
        return 'stylelint.config.mjs'
      },
    ],
  ]

  it.each(FORMS)(
    '%s reports a mistyped own name, and no declared name, own or --nave-*',
    async (_, write) => {
      const configFile = write()
      expect(await lint(configFile, using('var(--app-glod)'))).toEqual([STYLELINT_RULE])
      expect(await lint(configFile, using('var(--app-gold)'))).toEqual([])
      expect(await lint(configFile, usingDeclaredNaveName())).toEqual([])
    },
  )

  it.each<readonly [string, string, readonly string[]]>([
    [
      'Stylelint’s rule does not report: - A mistyped name with a fallback, as in `var(--app-glod, red)`.',
      using('var(--app-glod, red)'),
      [],
    ],
    [
      '- A mistyped name in the condition of an at-rule, as in `@supports (color: var(--app-glod))`.',
      '@supports (color: var(--app-glod)) { .a { width: 1px; } }',
      [],
    ],
    [
      'Nave’s rule reports both for `--nave-*` names, so keep it on.',
      using('var(--nave-typo, red)'),
      [NAVE_RULE],
    ],
    [
      'Nave’s rule reports both for `--nave-*` names, so keep it on.',
      '@supports (color: var(--nave-typo)) { .a { width: 1px; } }',
      [NAVE_RULE],
    ],
    [
      'A mistyped `--nave-*` name with no fallback then gets two reports, one from each rule.',
      using('var(--nave-typo)'),
      [NAVE_RULE, STYLELINT_RULE],
    ],
    [
      'Stylelint’s rule does report a name that only JavaScript sets, such as Base UI’s `--anchor-width`.',
      using('var(--anchor-width)'),
      [STYLELINT_RULE],
    ],
    ['Give that `var()` a fallback', using('var(--anchor-width, auto)'), []],
  ])('states "%s", and %s shows it', async (statement, css, expected) => {
    expect(section().prose.replaceAll("'", '’')).toContain(statement)
    const configFile = configListing('stated', fenceConfig().referenceFiles)
    const reported = await lint(configFile, css)
    expect(reported.toSorted((a, b) => a.localeCompare(b))).toEqual(expected)
  })

  it("states that without Nave's stylesheet each --nave-* name is reported, and it is", async () => {
    expect(section().prose).toContain(
      "without Nave's stylesheet it reports each `--nave-*` name you use",
    )
    const configFile = configListing('own-only', ['src/tokens.css'])
    expect(await lint(configFile, usingDeclaredNaveName())).toEqual([STYLELINT_RULE])
  })

  it('states that an @import inside a listed file is not followed, and it is not', async () => {
    expect(section().prose).toContain('An `@import` inside a listed file is not followed.')
    const { referenceFiles } = fenceConfig()
    const importing = configListing('importing', [...referenceFiles, 'src/importing.css'])
    const imported = configListing('imported', [...referenceFiles, 'src/imported.css'])
    expect(await lint(importing, using('var(--app-imported)'))).toEqual([STYLELINT_RULE])
    expect(await lint(imported, using('var(--app-imported)'))).toEqual([])
  })

  it('states that declaring a runtime name in a listed stylesheet stops its report, and it does', async () => {
    expect(section().prose).toContain('or declare the name in a stylesheet you list')
    const configFile = configListing('runtime', [
      ...fenceConfig().referenceFiles,
      'src/runtime.css',
    ])
    expect(await lint(configFile, using('var(--anchor-width)'))).toEqual([])
  })

  it('states that a path that matches no file stops stylelint with an error, and it does', async () => {
    expect(section().prose).toContain('If one matches no file, stylelint stops with an error.')
    const configFile = configListing('no-match', [...fenceConfig().referenceFiles, 'src/none.css'])
    await expect(lint(configFile, using('1px'))).rejects.toThrow(/none\.css/)
  })

  it.each([
    'Stylelint 17.9.0 or later.',
    'Stylelint 17 calls this setting experimental',
    '`@navecss/tokens` in your own `package.json`',
    'If you run stylelint 17 with `--cache`, clear the cache after a listed stylesheet changes.',
  ])('says "%s"', (statement) => {
    expect(section().prose).toContain(statement)
  })

  it('the list of what the package does not check points to the section', () => {
    expect(readmeSection(readme(), '## What it does not check').prose).toContain(
      'For names of your own, see "Checking your own custom property names".',
    )
  })
})
