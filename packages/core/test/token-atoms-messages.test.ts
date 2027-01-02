/**
 * What a developer reads for a name that is no atom, and on hover over `@nave`: how atoms are named
 * and where the installed list is, and no longer every name.
 */
import { describe, expect, it } from 'vitest'

import type { AtomDefinition } from '../src/atoms.ts'

import { formatDiagnostic } from '../src/directive/diagnostics-format.ts'
import { AVAILABLE, AVAILABLE_WITH_OWN, HOVER, REPORTS } from './fixtures/token-atoms-texts.ts'
import { viaPostcss } from './helpers/native-order.ts'
import { readText } from './helpers/token-atoms.ts'
import { appFiles, buildUsed, makeUsedApp } from './helpers/used-atoms-app.ts'

const OWN: Record<string, AtomDefinition> = {
  brandBox: { declarations: { color: 'red' } },
  brandCard: { declarations: { color: 'blue' } },
}

const report = (name: string, extend?: typeof OWN): string =>
  formatDiagnostic(
    { code: 'unknown-atom', endOffset: 0, name, offset: 0 },
    extend === undefined ? {} : { extend },
  )

/**
 * What is wrong with the last line of a report: a name from the list, a second list, or a URL.
 */
function problemsIn(text: string): string[] {
  const lines = text.split('\n')
  return [
    ...(lines.filter((line) => line.includes('Available:')).length === 1 ? [] : ['not one line']),
    ...(lines.at(-1)!.startsWith('Available: ') ? [] : ['not last']),
    ...(/\binteractive\b|\bstackPhoneOnly\b/.test(text) ? ['lists the atoms'] : []),
    ...(/https?:/.test(text) ? ['has a URL'] : []),
  ]
}

describe('AC-token-atoms-14: the report on an unknown atom', () => {
  it('AC-token-atoms-14: with a hint, without one, and with atoms of the project’s own', () => {
    expect(report('paddingContentMdd')).toBe(REPORTS.hint)
    expect(report('paddingControlMd')).toBe(REPORTS.plain)
    expect(report('paddingControlMd', OWN)).toBe(REPORTS.withOwn)
    expect(problemsIn(REPORTS.plain)).toEqual([])
    expect(problemsIn(REPORTS.withOwn)).toEqual([])
  })

  it('AC-token-atoms-14: three in one stylesheet are one report with one last line', async () => {
    const css = ['paddingControlMd', 'fontSizeSn', 'zqzqzq']
      .map((name) => `.a { @nave ${name}; }`)
      .join('\n')
    const run = viaPostcss(css, { extend: OWN, from: '/app/src/card.css', onUnknown: 'error' })

    await expect(run).rejects.toMatchObject({ message: REPORTS.folded })
    expect(problemsIn(REPORTS.folded)).toEqual([])
  })

  it('AC-token-atoms-14: a cx() report ends with the line and never lists the project’s own atoms', async () => {
    const app = makeUsedApp(
      appFiles({
        'src/row.js':
          "import { cx } from '@navecss/core/cx'\ndocument.body.className = cx('paddingControlMd')\n",
      }),
    )
    try {
      const { error } = await buildUsed(app, { options: { extend: OWN } })

      expect(error?.split('\n').at(-1)).toBe(AVAILABLE)
      expect(problemsIn(error!)).toEqual([])
    } finally {
      app.dispose()
    }
  })

  it('AC-token-atoms-14: a line that still joins every name is found', () => {
    const joined = `Available: interactive, stackPhoneOnly`

    expect(problemsIn(joined)).toEqual(['lists the atoms'])
    expect(AVAILABLE_WITH_OWN.startsWith(AVAILABLE)).toBe(true)
  })
})

describe('AC-token-atoms-14: the hover over @nave', () => {
  it('AC-token-atoms-14: the shipped description is as reviewed', () => {
    const data = JSON.parse(readText('packages/core/nave.css-data.json')) as {
      atDirectives: { description: { value: string } }[]
    }

    expect(data.atDirectives[0]!.description.value).toBe(HOVER)
  })
})
