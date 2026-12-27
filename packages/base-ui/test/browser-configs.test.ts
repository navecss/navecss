/**
 * AC-scaling-lengths-21: the rows that read a length in a page run from their own Vitest browser
 * config, which names Chromium, Firefox and WebKit, and `test:browser` runs it.
 */
import { globSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import browserConfig from '../vitest.browser.config.ts'
import enginesConfig from '../vitest.browser.engines.config.ts'
import { PACKAGE_DIR } from './support/stylesheet.ts'
import { CURRENT_MINOR, MINORS } from './support/w6-minors.ts'

interface Project {
  readonly test?: {
    readonly browser?: { readonly instances?: readonly { readonly browser: string }[] }
    readonly exclude?: readonly string[]
    readonly include?: readonly string[]
    readonly name?: string
  }
}

const projects =
  (enginesConfig as { test?: { projects?: readonly Project[] } }).test?.projects ?? []

const enginesOf = (name: string): string[] =>
  (projects.find(({ test }) => test?.name === name)?.test?.browser?.instances ?? []).map(
    ({ browser }) => browser,
  )

const filesOf = (name: string): string[] => {
  const test = projects.find((project) => project.test?.name === name)?.test
  return globSync([...(test?.include ?? [])], { cwd: PACKAGE_DIR, exclude: test?.exclude ?? [] })
}

/**
The criteria with a row that has to run in every engine.
 */
const IN_EVERY_ENGINE = ['05', '06', '07', '09', '11', '18', '20', '22', '23']

describe('AC-scaling-lengths-21 covers: R13 (the engines config)', () => {
  it('names chromium, firefox and webkit, at one and two device pixels per CSS pixel', () => {
    expect(enginesOf('ratio-1')).toEqual(['chromium', 'firefox', 'webkit'])
    expect(enginesOf('ratio-2')).toEqual(['chromium', 'firefox', 'webkit'])
  })

  it('runs every criterion that is read in a page in all three', () => {
    const text = filesOf('ratio-1')
      .map((file) => readFileSync(path.join(PACKAGE_DIR, file), 'utf8'))
      .join('\n')

    expect(
      IN_EVERY_ENGINE.filter((id) => !text.includes(`AC-scaling-lengths-${id} covers:`)),
    ).toEqual([])
  })

  it('runs the browser’s own font size setting in the two engines that offer it', () => {
    expect(enginesOf('large-text-chromium')).toEqual(['chromium'])
    expect(enginesOf('large-text-firefox')).toEqual(['firefox'])
    expect(filesOf('large-text-chromium')).toEqual(filesOf('large-text-firefox'))
    expect(filesOf('large-text-chromium')).toHaveLength(1)
  })

  it('is run by test:browser', () => {
    const { scripts } = JSON.parse(
      readFileSync(path.join(PACKAGE_DIR, 'package.json'), 'utf8'),
    ) as { scripts: Record<string, string> }

    expect(scripts['test:browser']).toContain('test:browser:engines')
    expect(scripts['test:browser:engines']).toContain('--config vitest.browser.engines.config.ts')
  })
})

describe('the browser config', () => {
  it('has a browser project for each minor below the devDependency, under React 19 and 18', () => {
    const { projects = [] } =
      (browserConfig as { test?: { projects?: { test?: { name?: string } }[] } }).test ?? {}
    const names = new Set(projects.map((project) => project.test?.name))
    const wanted = MINORS.filter(({ version }) => version !== CURRENT_MINOR.version).flatMap(
      ({ version }) => [`base-ui-${version}`, `base-ui-${version}-react-18`],
    )
    expect(wanted.filter((name) => !names.has(name))).toEqual([])
  })
})
