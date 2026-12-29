/**
 * Which config files the plugin reads, where Next.js's bundlers do not read the same ones. In an
 * app without a `tsconfig.json`, Turbopack takes the config nearest to the file that writes an
 * import, and webpack the app's `jsconfig.json`, which it reads as JSON5 and without what it
 * extends. The plugin reads each of them, so the file either bundler takes is found.
 */
import { rmSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { Project } from './helpers/project.ts'

import { emptyInputs } from '../src/resolution-inputs.ts'
import { createResolver } from '../src/resolve.ts'
import { moduleSource, runAndRead } from './helpers/graph-fixture.ts'
import { makeProject, registerIsolation } from './helpers/plugin-fixtures.ts'

registerIsolation()

/**
 * The text of a config whose `@/*` alias names `targets`.
 */
const aliasTo = (...targets: string[]): string =>
  JSON.stringify({ compilerOptions: { paths: { '@/*': targets } } })

/**
 * An app at `apps/web` that has no config but the ones in `files`, with an empty module at each of
 * `modules`.
 */
function appWith(files: Record<string, string>, modules: readonly string[] = []): Project {
  const empty = Object.fromEntries(modules.map((name) => [name, '']))
  const project = makeProject({ ...empty, ...files }, 'apps/web')
  if (files['tsconfig.json'] === undefined) rmSync(path.join(project.dir, 'tsconfig.json'))
  return project
}

/**
 * The files `specifier` reaches from the module `from`, relative to the app and sorted.
 */
function filesOf(project: Project, specifier: string, from: string): string[] {
  const resolver = createResolver(project.dir, ['production'])
  const { files } = resolver.resolve(path.join(project.dir, from), specifier, false)
  return files
    .map((file) => path.relative(project.dir, file))
    .toSorted((a, b) => a.localeCompare(b))
}

/**
 * The config files the resolution of `specifier` from `from` depends on, relative to the app.
 */
function configsNoted(project: Project, specifier: string, from: string): string[] {
  const inputs = emptyInputs()
  const resolver = createResolver(project.dir, ['production'], inputs)
  resolver.resolve(path.join(project.dir, from), specifier, false)
  return [...inputs.files]
    .filter((file) => /[jt]sconfig\.json$/u.test(file))
    .map((file) => path.relative(project.dir, file))
}

const UI = '../../packages/ui'

describe('an import written in a workspace package of an app without a tsconfig.json', () => {
  const MODULES = ['card.js', `${UI}/src/card.js`]

  it.each(['jsconfig.json', 'tsconfig.json'])(
    'reaches the file the %s of the package names, and the file the app config names',
    (name) => {
      const project = appWith(
        { 'jsconfig.json': aliasTo('./*'), [`${UI}/${name}`]: aliasTo('./src/*') },
        MODULES,
      )
      expect(filesOf(project, '@/card', `${UI}/index.js`)).toEqual([`${UI}/src/card.js`, 'card.js'])
    },
  )

  it('reaches the file the app jsconfig.json names when the package has no config', () => {
    const project = appWith({ 'jsconfig.json': aliasTo('./*') }, MODULES)
    expect(filesOf(project, '@/card', `${UI}/index.js`)).toEqual(['card.js'])
  })

  it('follows the tsconfig.json of the package before its jsconfig.json', () => {
    const project = appWith(
      {
        'jsconfig.json': aliasTo('./*'),
        [`${UI}/tsconfig.json`]: aliasTo('./src/*'),
        [`${UI}/jsconfig.json`]: aliasTo('./other/*'),
      },
      [...MODULES, `${UI}/other/card.js`],
    )
    expect(filesOf(project, '@/card', `${UI}/index.js`)).toEqual([`${UI}/src/card.js`, 'card.js'])
  })

  it('follows what the config of the package extends', () => {
    const project = appWith(
      {
        'jsconfig.json': aliasTo('./*'),
        [`${UI}/jsconfig.json`]: JSON.stringify({ extends: './base.json' }),
        [`${UI}/base.json`]: aliasTo('./src/*'),
      },
      MODULES,
    )
    expect(filesOf(project, '@/card', `${UI}/index.js`)).toEqual([`${UI}/src/card.js`, 'card.js'])
  })

  it('takes the nearest of two configs above it', () => {
    const project = appWith(
      {
        'jsconfig.json': aliasTo('./*'),
        [`${UI}/jsconfig.json`]: aliasTo('./src/*'),
        [`${UI}/lib/jsconfig.json`]: aliasTo('./own/*'),
      },
      [...MODULES, `${UI}/lib/own/card.js`],
    )
    expect(filesOf(project, '@/card', `${UI}/lib/deep/index.js`)).toEqual([
      `${UI}/lib/own/card.js`,
      'card.js',
    ])
  })

  it.each([
    ['with a config of its own', { [`${UI}/jsconfig.json`]: aliasTo('./src/*') }, ['src/card.js']],
    ['with none', {}, []],
  ])(
    'does not follow what the app jsconfig.json extends, which no bundler reads there, %s',
    (_which, config, found) => {
      const project = appWith(
        {
          'jsconfig.json': JSON.stringify({ extends: './base.json' }),
          'base.json': aliasTo('./*'),
          ...config,
        },
        MODULES,
      )
      const expected = found.map((name) => `${UI}/${name}`)
      expect(filesOf(project, '@/card', `${UI}/index.js`)).toEqual(expected)
    },
  )

  it('reaches the file its own config names when the app has no config', () => {
    const project = appWith({ [`${UI}/jsconfig.json`]: aliasTo('./src/*') }, MODULES)
    expect(filesOf(project, '@/card', `${UI}/index.js`)).toEqual([`${UI}/src/card.js`])
  })

  it('follows only the app config when that is a tsconfig.json, as both bundlers do', () => {
    const project = appWith(
      { 'tsconfig.json': aliasTo('./*'), [`${UI}/jsconfig.json`]: aliasTo('./src/*') },
      MODULES,
    )
    expect(filesOf(project, '@/card', `${UI}/index.js`)).toEqual(['card.js'])
  })

  it('is not stopped by a config of the package that cannot be read, which webpack never opens', () => {
    const project = appWith(
      { 'jsconfig.json': aliasTo('./*'), [`${UI}/jsconfig.json`]: '{ "compilerOptions": ' },
      MODULES,
    )
    expect(filesOf(project, '@/card', `${UI}/index.js`)).toEqual(['card.js'])
    expect(createResolver(project.dir, ['production']).configProblems).toEqual([])
  })

  it('has the config of the package watched, and each place a nearer one would be', () => {
    const project = appWith(
      { 'jsconfig.json': aliasTo('./*'), [`${UI}/jsconfig.json`]: aliasTo('./src/*') },
      MODULES,
    )
    expect(configsNoted(project, '@/card', `${UI}/lib/index.js`)).toEqual(
      expect.arrayContaining([
        `${UI}/jsconfig.json`,
        `${UI}/tsconfig.json`,
        `${UI}/lib/jsconfig.json`,
        `${UI}/lib/tsconfig.json`,
      ]),
    )
  })

  it('has the earlier targets of the alias of the package watched', () => {
    const inputs = emptyInputs()
    const project = appWith(
      { 'jsconfig.json': aliasTo('./*'), [`${UI}/jsconfig.json`]: aliasTo('./new/*', './src/*') },
      MODULES,
    )
    const from = path.join(project.dir, UI, 'index.js')
    createResolver(project.dir, ['production'], inputs).resolve(from, '@/card', false)
    expect(inputs.stems.values().toArray()).toContainEqual({
      directory: path.join(project.dir, UI, 'new'),
      stem: 'card',
    })
  })
})

describe('an import written in an installed package', () => {
  it('has no config looked for beside it', () => {
    const project = appWith({
      'jsconfig.json': aliasTo('./*'),
      'node_modules/kit/tsconfig.json': aliasTo('./src/*'),
      'node_modules/kit/y.js': '',
    })
    const configs = configsNoted(project, './y', 'node_modules/kit/index.js')
    expect(configs).toEqual(['tsconfig.json', 'jsconfig.json'])
  })
})

describe('an import written in an app without a tsconfig.json', () => {
  it('reaches the file the config above the app names when the app has none', () => {
    const project = appWith({ '../../jsconfig.json': aliasTo('./apps/web/*') }, ['card.js'])
    expect(filesOf(project, '@/card', 'app/page.jsx')).toEqual(['card.js'])
  })

  it('reaches the file the config of its directory names, and the file the app config names', () => {
    const project = appWith(
      { 'jsconfig.json': aliasTo('./*'), 'lib/jsconfig.json': aliasTo('./own/*') },
      ['card.js', 'lib/own/card.js'],
    )
    expect(filesOf(project, '@/card', 'lib/index.js')).toEqual(['card.js', 'lib/own/card.js'])
    expect(filesOf(project, '@/card', 'app/page.jsx')).toEqual(['card.js'])
  })
})

describe('a problem in the file only the config of a workspace package leads to', () => {
  it('is reported, whichever bundler runs', async () => {
    const project = appWith({
      'jsconfig.json': aliasTo('./*'),
      'app/page.jsx': `import '../${UI}/index.js'\n\nexport default function Page() {\n  return null\n}\n`,
      'card.js': moduleSource('card.js', ['flex']),
      [`${UI}/tsconfig.json`]: aliasTo('./src/*'),
      [`${UI}/index.js`]: "import '@/card'\n",
      [`${UI}/src/card.js`]:
        "import { cx } from '@navecss/core/cx'\n\nexport const look = (x) => cx(x)\n",
    })
    const { atoms, record } = await runAndRead(project)
    expect(atoms).toContain('flex')
    expect(record.problems).toEqual([
      expect.objectContaining({
        file: `${UI}/src/card.js`,
        text: expect.stringContaining('the argument is not a literal atom name') as string,
      }),
    ])
  })
})

describe('a stylesheet of a workspace package', () => {
  it('reaches the stylesheet the config of the package names, and the one the app config names', async () => {
    const sheet = '.card { color: red }\n'
    const project = appWith({
      'jsconfig.json': aliasTo('./*'),
      'app/page.jsx': `import '${UI.replace('../../', '../../../')}/ui.css'\n\nexport default function Page() {\n  return null\n}\n`,
      'card.css': sheet,
      [`${UI}/jsconfig.json`]: aliasTo('./src/*'),
      [`${UI}/ui.css`]: "@import '@/card.css';\n",
      [`${UI}/src/card.css`]: sheet,
    })
    const { record } = await runAndRead(project)
    expect(Object.keys(record.files)).toEqual(
      expect.arrayContaining(['card.css', `${UI}/src/card.css`]),
    )
  })
})

/**
 * The problems with the config of an app whose `jsconfig.json` is `text`.
 */
function configProblemsOf(text: string, files: Record<string, string> = {}): string[] {
  const project = appWith({ 'jsconfig.json': text, ...files })
  return createResolver(project.dir, ['production']).configProblems.map(
    ({ file, text: said }) => `${file}: ${said}`,
  )
}

describe('a jsconfig.json webpack accepts and Turbopack does not', () => {
  it.each([
    ['keys without quotes', "{ compilerOptions: { paths: { '@/*': ['./a/*'] } } }"],
    ['strings in single quotes', `{ 'compilerOptions': { 'paths': { '@/*': ['./a/*'] } } }`],
    [
      'comments, trailing commas and a byte order mark too',
      "\u{FEFF}// Aliases.\n{ compilerOptions: { paths: { '@/*': ['./a/*',], }, /* none */ }, } // end",
    ],
    [
      'values of every other kind beside the aliases',
      "{ a: +1, b: -.5, c: 0xF, i: 2., j: 10.5E-3, d: Infinity, e: -NaN, f: null, g: true, h: 'x\\\ny', k: 0, l: 0.5, m: 1e05, compilerOptions: { paths: { '@/*': ['./a/*'] } } }",
    ],
    [
      'an escape in a name that JSON5 has too',
      String.raw`{ \u0061: 1, compilerOptions: { p\u0061ths: { '@/*': ['./a/*'] } } }`,
    ],
    [
      'escapes in strings that JSON5 has too',
      String.raw`{ a: '\\1', b: '\0', c: '\\u{41}', d: '\x41\u0041\q', compilerOptions: { paths: { '@/*': ['./a/*'] } } }`,
    ],
  ])('is read when it has %s', (_what, text) => {
    const project = appWith({ 'jsconfig.json': text }, ['a/card.js'])
    expect(filesOf(project, '@/card', 'app/page.jsx')).toEqual(['a/card.js'])
    expect(configProblemsOf(text)).toEqual([])
  })

  it.each([
    ['a file that is not there', './gone.json', {}],
    ['a package that is not installed', 'gone', {}],
    ['a file that is not JSON', './base.json', { 'base.json': '{ "compilerOptions": ' }],
  ])('is no problem when it extends %s, which webpack never opens', (_what, name, files) => {
    const text = JSON.stringify({
      extends: name,
      compilerOptions: { paths: { '@/*': ['./a/*'] } },
    })
    const project = appWith({ 'jsconfig.json': text, ...files }, ['a/card.js'])
    expect(filesOf(project, '@/card', 'app/page.jsx')).toEqual(['a/card.js'])
    expect(configProblemsOf(text, files)).toEqual([])
  })

  it('leads to the package webpack takes, and to the file Turbopack takes through what it extends', () => {
    const project = appWith(
      {
        'jsconfig.json': JSON.stringify({ extends: './base.json' }),
        'base.json': JSON.stringify({ compilerOptions: { paths: { kit: ['./src/kit'] } } }),
      },
      ['src/kit.js', 'node_modules/kit/index.js'],
    )
    expect(filesOf(project, 'kit', 'app/page.jsx')).toEqual([
      'node_modules/kit/index.js',
      'src/kit.js',
    ])
  })
})

describe('a config neither bundler can read', () => {
  it.each([
    ['is cut off', '{ "compilerOptions": '],
    ['holds a call', '{ compilerOptions: make() }'],
    ['holds a template', '{ compilerOptions: `a` }'],
    ['holds a computed key', "{ ['compilerOptions']: {} }"],
    ['holds a method', '{ compilerOptions() {} }'],
    ['holds a shorthand key', '{ compilerOptions }'],
    ['holds a spread', '{ ...compilerOptions }'],
    ['holds a hole in a list', '{ include: [,] }'],
    ['holds a regular expression', '{ include: /a/ }'],
    ['holds a number with separators', '{ a: 1_000 }'],
    ['holds a binary number', '{ a: 0b10 }'],
    ['holds an octal number', '{ a: 0o10 }'],
    ['holds a number that starts with a zero', '{ a: 08 }'],
    ['holds an octal number written with a zero alone', '{ a: 010 }'],
    ['holds a zero written twice', '{ a: 00 }'],
    ['holds a negative number that starts with a zero', '{ a: -08.5 }'],
    [String.raw`holds the escape \1`, String.raw`{ a: '\1' }`],
    [String.raw`holds the escape \8`, String.raw`{ a: '\8' }`],
    [String.raw`holds the escape \01`, String.raw`{ a: '\01' }`],
    [String.raw`holds the escape \u{41}`, String.raw`{ a: '\u{41}' }`],
    ['holds one of these after an escaped backslash', String.raw`{ a: '\\\1' }`],
    ['holds one of these in a key', String.raw`{ '\1': 1 }`],
    ['holds a braced escape in a name', String.raw`{ \u{61}: 1 }`],
    ['holds a braced escape later in a name', String.raw`{ a\u{62}: 1 }`],
    ['holds a braced escape in the name of a number', String.raw`{ a: \u{49}nfinity }`],
    ['holds an escape in the name of a number', String.raw`{ a: -\u0049nfinity }`],
    ['holds a name for a value', '{ a: foo }'],
    ['holds a number with two signs', '{ a: - -1 }'],
    ['holds an operator other than a sign', '{ a: !1 }'],
    ['holds a string with a sign', '{ a: -"x" }'],
    ['holds a name alone', '{ Infinity }'],
    ['holds a number for a key', '{ 1: 2 }'],
    ['holds a value in parentheses', '{ compilerOptions: ({}) }'],
    ['is in parentheses', '({})'],
    ['holds two values', '{} {}'],
    ['ends the value and starts another statement', '{}); ({}'],
  ])('is a problem in jsconfig.json when it %s', (_what, text) => {
    expect(configProblemsOf(text)).toEqual([
      expect.stringMatching(/^jsconfig\.json: .*it could not be read as JSON/u),
    ])
  })

  it.each([
    ['keys without quotes', '{ compilerOptions: { paths: {} } }', 'it could not be read as JSON'],
    ['an extends that names no file', '{ "extends": "./gone.json" }', "extends './gone.json'"],
  ])('is a problem in tsconfig.json when it has %s', (_what, text, reason) => {
    const project = appWith({ 'tsconfig.json': text })
    const { configProblems } = createResolver(project.dir, ['production'])
    expect(configProblems.map((problem) => problem.file)).toEqual(['tsconfig.json'])
    expect(configProblems[0]!.text).toContain(reason)
  })
})
