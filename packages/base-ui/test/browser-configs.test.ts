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
  readonly resolve?: {
    readonly alias?: readonly { readonly find: RegExp; readonly replacement: string }[]
  }
  readonly test?: {
    readonly browser?: {
      readonly enabled?: boolean
      readonly instances?: readonly { readonly browser: string }[]
    }
    readonly exclude?: readonly string[]
    readonly include?: readonly string[]
    readonly name?: string
  }
}

const projectsOf = (config: unknown): readonly Project[] =>
  (config as { test?: { projects?: readonly Project[] } }).test?.projects ?? []

const projects = projectsOf(enginesConfig)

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

/**
What an import of `specifier` turns into in a project: the first alias that matches it applies.
 */
const resolvedIn = (project: Project, specifier: string): string => {
  const entry = project.resolve?.alias?.find(({ find }) => find.test(specifier))
  if (!entry) return specifier
  return specifier.replace(entry.find, (_match, rest: unknown) =>
    entry.replacement.split('$1').join(typeof rest === 'string' ? rest : ''),
  )
}

interface Run {
  readonly enabled: boolean | undefined
  readonly imports: readonly string[]
}

const runOf = (name: string): Run | undefined => {
  const project = projectsOf(browserConfig).find(({ test }) => test?.name === name)
  return (
    project && {
      enabled: project.test?.browser?.enabled,
      imports: ['react', 'react-dom', '@base-ui/react/menu'].map((specifier) =>
        resolvedIn(project, specifier),
      ),
    }
  )
}

const expectedRun = (baseUi: string, react = ''): Run => ({
  enabled: true,
  imports: [`react${react}`, `react-dom${react}`, `${baseUi}/menu`],
})

describe('the browser config', () => {
  it('runs each minor below the devDependency under React 19 and 18, and the devDependency under 18', () => {
    const older = MINORS.filter(({ version }) => version !== CURRENT_MINOR.version)
    const wanted = new Map<string, Run>([
      ...older.map(({ alias, version }) => [`base-ui-${version}`, expectedRun(alias)] as const),
      ...older.map(
        ({ alias, version }) => [`base-ui-${version}-react-18`, expectedRun(alias, '-18')] as const,
      ),
      ['current-react-18', expectedRun(CURRENT_MINOR.alias, '-18')],
    ])
    const found = new Map(Array.from(wanted.keys(), (name) => [name, runOf(name)]))
    expect(found).toEqual(wanted)
  })
})
