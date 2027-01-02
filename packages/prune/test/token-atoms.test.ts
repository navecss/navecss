/**
 * The token atoms on Next.js: what the plugin ships keeps the order of core's `atomic.css`, and the
 * report on an unknown atom ends with core's line.
 */
import postcss from 'postcss'
import { describe, expect, it } from 'vitest'

import { AVAILABLE } from '../../core/test/fixtures/token-atoms-texts.ts'
import { pageWith, PLAIN_LAYOUT, runScenario, useScratchProjects } from './helpers/atoms-fixture.ts'
import { makeProject, PAGE_WITH_PROP, registerIsolation } from './helpers/plugin-fixtures.ts'
import { runAtomic } from './helpers/plugin-run.ts'
import { ATOMIC_CSS, recordOf } from './helpers/project.ts'
import { useUsedAtoms } from './helpers/used-atoms-fixture.ts'
import { EXTEND, IMPORT } from './helpers/used-atoms-rows.ts'

registerIsolation()
const create = useScratchProjects()
const { read } = useUsedAtoms()

const USED = [
  'paddingBlockContentSm',
  'gapLayoutMd',
  'paddingContentLg',
  'gap',
  'fontSize2xl',
  'flex',
] as const

/**
 * The atoms' classes in a stylesheet, in order.
 */
function classesIn(css: string): string[] {
  const classes: string[] = []
  postcss.parse(css).walkRules(/^\.nave-[\w-]+$/, (rule) => {
    classes.push(rule.selector.slice(1))
  })
  return classes
}

describe('AC-token-atoms-07: a page that uses some atoms keeps their order', () => {
  it('AC-token-atoms-07: the used atoms are in the order of atomic.css, not in the order of the call', async () => {
    const { css } = await runScenario(create, {
      files: {
        'app/layout.tsx': PLAIN_LAYOUT,
        'app/page.tsx': pageWith(`cx(${USED.map((name) => `'${name}'`).join(', ')})`),
      },
    })
    const shipped = classesIn(css)

    expect(shipped).toHaveLength(USED.length)
    expect(shipped).toEqual(classesIn(ATOMIC_CSS).filter((name) => shipped.includes(name)))
  })
})

describe('AC-token-atoms-14: the report on an unknown atom on Next.js', () => {
  it('AC-token-atoms-14: it ends with the line, without the project’s own atoms', async () => {
    const outcome = await read({
      modules: { 'components/row.js': `${IMPORT}cx('paddingControlMd')\n` },
      options: { extend: EXTEND },
    })
    const lines = outcome.text.split('\n')

    expect(lines.at(-1)).toBe(AVAILABLE)
    expect(lines.filter((line) => line.startsWith('Available: '))).toHaveLength(1)
    expect(outcome.text).not.toContain('Your own')
  })

  it('AC-token-atoms-14: a directive’s report lists them', async () => {
    const project = makeProject({ 'app/page.tsx': PAGE_WITH_PROP })
    await runAtomic(
      project,
      [{ css: '.card {\n  @nave paddingControlMd;\n}\n', file: 'app/globals.css' }],
      { options: { extend: EXTEND } },
    )
    const [problem] = recordOf(project).directiveProblems

    expect(problem?.text.split('\n').at(-1)).toBe(`${AVAILABLE} Your own: brandBox.`)
  })
})
