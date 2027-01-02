/**
 * AC-consumer-constraints-49 covers: R27. The packed README's section on the color config: its
 * fences run as printed, and each thing it states holds.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { packTarball } from './helpers/pack.ts'
import { type ReadmeSection, readmeSection } from './helpers/readme.ts'
import { type ScratchProject, scratchProject } from './helpers/scratch-project.ts'

const PACKAGE = '@navecss/stylelint-config'
const STRICT_VALUE = 'scale-unlimited/declaration-strict-value'
const OLD_FILE = 'src/old/a.css'
const NEW_FILE = 'src/a.css'
const COLOR_RED = '.a { color: red; }'
const PADDING_13 = '.a { padding: 13px; }'

const shared: { project?: ScratchProject } = {}

const section = (): ReadmeSection =>
  readmeSection(
    packTarball().read('package/README.md'),
    '### Checking only colors in your old files',
  )

const lint = (configFile: string, css: string, file = OLD_FILE): Promise<string[]> =>
  shared.project!.rulesReported(configFile, css, file)

/**
 * Writes `config` as a JSON config of the project, and returns its file name.
 */
function jsonConfig(name: string, config: object): string {
  const file = `${name}.json`
  shared.project!.write(file, JSON.stringify(config))
  return file
}

beforeAll(() => {
  shared.project = scratchProject()
})

afterAll(() => {
  shared.project?.remove()
})

describe('AC-consumer-constraints-49 covers: R27 (the README on the color config)', () => {
  it('the JSON fence, used verbatim, checks only colors in the files it names, and everything elsewhere', async () => {
    shared.project!.write('.stylelintrc.json', section().fence('json'))
    expect(await lint('.stylelintrc.json', COLOR_RED)).toEqual([STRICT_VALUE])
    expect(await lint('.stylelintrc.json', PADDING_13)).toEqual([])
    expect(await lint('.stylelintrc.json', COLOR_RED, NEW_FILE)).toEqual([STRICT_VALUE])
    expect(await lint('.stylelintrc.json', PADDING_13, NEW_FILE)).toEqual([STRICT_VALUE])
  })

  it("the JavaScript fence, used verbatim as the overrides, does the same over the project's own rules", async () => {
    shared.project!.write(
      'stylelint.config.mjs',
      `import config from '${PACKAGE}'\n${section().fence('js')}
export default {
  extends: ['${PACKAGE}'],
  rules: { '${STRICT_VALUE}': config.rules['${STRICT_VALUE}'] },
  overrides,
}
`,
    )
    expect(await lint('stylelint.config.mjs', COLOR_RED)).toEqual([STRICT_VALUE])
    expect(await lint('stylelint.config.mjs', PADDING_13)).toEqual([])
  })

  it('states that the later config of one extends list decides, and it does', async () => {
    expect(section().prose).toContain('In one `extends` list, that is the later config.')
    const colorLast = jsonConfig('color-last', { extends: [PACKAGE, `${PACKAGE}/color`] })
    const colorFirst = jsonConfig('color-first', { extends: [`${PACKAGE}/color`, PACKAGE] })
    expect(await lint(colorLast, PADDING_13)).toEqual([])
    expect(await lint(colorFirst, PADDING_13)).toEqual([STRICT_VALUE])
  })

  it('states that the color override goes after one that loads the full config, and it has to', async () => {
    expect(section().prose).toContain(
      'If another override loads the full config for the same files, put the color one after it.',
    )
    const full = { files: ['src/old/**/*.css'], extends: [PACKAGE] }
    const color = { files: ['src/old/**/*.css'], extends: [`${PACKAGE}/color`] }
    const colorAfter = jsonConfig('color-after', { extends: [PACKAGE], overrides: [full, color] })
    const colorBefore = jsonConfig('color-before', { extends: [PACKAGE], overrides: [color, full] })
    expect(await lint(colorAfter, PADDING_13)).toEqual([])
    expect(await lint(colorBefore, PADDING_13)).toEqual([STRICT_VALUE])
  })

  it("states that the JSON override changes nothing when the project's own rules set the check, and it does not", async () => {
    expect(section().prose).toContain(
      `If your own \`rules\` also set \`${STRICT_VALUE}\`, the override above changes nothing`,
    )
    const own = { [STRICT_VALUE]: [['padding'], { ignoreFunctions: false }] }
    const fence = JSON.parse(section().fence('json')) as object
    const config = jsonConfig('own-rules', { ...fence, rules: own })
    expect(await lint(config, PADDING_13)).toEqual([STRICT_VALUE])
    expect(await lint(config, COLOR_RED)).toEqual([])
  })

  it('states that a literal color in a shadow is not reported, and it is not', async () => {
    expect(section().prose).toContain(
      '`box-shadow` is left out, so a literal color in a shadow is not reported in these files',
    )
    shared.project!.write('shadow.json', section().fence('json'))
    const shadow = '.a { box-shadow: 0 1px 2px red; }'
    expect(await lint('shadow.json', shadow)).toEqual([])
    expect(await lint('shadow.json', shadow, NEW_FILE)).not.toEqual([])
  })

  it('states that, used alone, it does not make @nave known to stylelint, and it does not', async () => {
    expect(section().prose).toContain(
      'Used without the full config, it does not make `@nave` known to stylelint.',
    )
    const rules = { 'at-rule-no-unknown': true }
    const nave = '.a { @nave interactive; }'
    const alone = jsonConfig('alone', { extends: [`${PACKAGE}/color`], rules })
    expect(await lint(alone, nave)).toEqual(['at-rule-no-unknown'])
    expect(await lint(jsonConfig('full', { extends: [PACKAGE], rules }), nave)).toEqual([])
  })

  it('says what counts as color', () => {
    expect(section().prose).toContain(
      'Color means `color`, every property whose name ends in `-color`, `fill` and `stroke`.',
    )
  })
})
