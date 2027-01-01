/**
 * Scratch edits of the source, each a mistake in how the record judges the App Router's stylesheets,
 * with the inputs of `layer-order-pages-only-rows.ts` it gets wrong. Not a test file and registers no
 * tests.
 */
import type { Edits } from './source-variant.ts'

import { ASSETS } from './layer-order-pages-only-rows.ts'

export interface Mutant {
  readonly edits: Edits
  readonly name: string
  /**
   * The names of the rows it gets wrong, in the order of the rows.
   */
  readonly reds: readonly string[]
}

const COUNT = "count === 'none'"
const REPLAYED = 'replayLayerOrder([{ css, stylesheet: file }]'
const NAMED = 'if (named.values().some((files) => files.length === 0)) return false\n'

/**
 * Nave's seven layers, each with the rows that register that one alone.
 */
const SEVEN: readonly (readonly [layer: string, reds: readonly string[]])[] = [
  ['tokens.defaults', ['a1, registers tokens.defaults', 'b, the nested block form']],
  [
    'tokens.presets',
    [
      'a2, registers tokens.presets',
      'an @import that nests a layer of Nave',
      'a byte order mark in a stylesheet imported into a parent',
    ],
  ],
  ['reset', ['a3, registers reset', 'd, two @import away']],
  [
    'atomic',
    [
      'a4, registers atomic',
      'c, under @media',
      'c, under @supports',
      'f, from a file at the project root',
      'a byte order mark ahead of a layer',
    ],
  ],
  ['components.nave', ['a5, registers components.nave', 'j, a stylesheet of a package']],
  ['components.consumer', ['a6, registers components.consumer']],
  [
    'overrides',
    [
      'a7, registers overrides',
      'e, through composes in a CSS Module',
      'an @import into a layer of Nave',
      'a byte order mark ahead of an @import into a layer of Nave',
    ],
  ],
]

/**
 * Counts a bare parent as a name of Nave's.
 */
export const PARENTS_COUNTED: Edits = {
  'app-router-css': [
    [COUNT, String.raw`${COUNT} && !/@layer[^;{]*\b(?:components|tokens)\s*[,;{]/u.test(css)`],
  ],
}

/**
 * Takes an image, data or a declaration file for one that may bring in CSS.
 */
export const ASSETS_UNKNOWN: Edits = { 'graph-walk': [['!isAssetFile(file)', 'file !== String()']] }

/**
 * Does not follow an `@import`, and takes what it names for quiet.
 */
export const IMPORTS_NOT_FOLLOWED: Edits = {
  'app-router-css': [
    ['    isWhole = false\n    return undefined', "    return { css: '', stylesheet: url }"],
  ],
  stylesheets: [["walkAtRules('import'", "walkAtRules('not-import'"]],
}

/**
 * Takes every stylesheet that is not core's for one without Nave's layers.
 */
export const ONLY_CORE_COUNTS: Edits = {
  'app-router-css': [
    ['.every((file) => isWithoutNave(file, graph.stylesheetImports))', '.every(() => true)'],
  ],
}

export const MUTANTS: readonly Mutant[] = [
  ...SEVEN.map(([layer, reds]) => ({
    name: `${layer} left out of the seven`,
    edits: {
      'app-router-css': [
        [COUNT, `(${COUNT} || registered.join() === '${layer}')`],
        ['const { count, outcome }', 'const { count, outcome, registered }'],
      ],
    } satisfies Edits,
    reds,
  })),
  {
    name: 'the parents counted',
    edits: PARENTS_COUNTED,
    reds: ['p, the parent tokens', 'p, the parent components', 'p, the parents in the other order'],
  },
  {
    name: 'a registration under a condition skipped',
    edits: {
      'app-router-css': [
        [
          REPLAYED,
          'replayLayerOrder([{ css: css.split(/@(?:media|supports)/u, 1)[0]!, stylesheet: file }]',
        ],
      ],
    },
    reds: ['c, under @media', 'c, under @supports'],
  },
  {
    name: 'the nested block form skipped',
    edits: {
      'app-router-css': [
        [
          REPLAYED,
          String.raw`replayLayerOrder([{ css: css.replace(/\{\s*@layer defaults \{\}/u, () => '{'), stylesheet: file }]`,
        ],
      ],
    },
    reds: ['b, the nested block form'],
  },
  {
    name: '@import not followed',
    edits: IMPORTS_NOT_FOLLOWED,
    reds: [
      'd, two @import away',
      'an @import that nests a layer of Nave',
      'a byte order mark in a stylesheet imported into a parent',
      'h, core by @import',
      'm, an @import that leads nowhere',
      'n, another site',
      'n, another site, no scheme',
      'n, an absolute path',
      'an @import with two candidates into a parent',
    ],
  },
  {
    name: 'composes not followed',
    edits: { stylesheets: [["walkDecls('composes'", "walkDecls('not-composes'"]] },
    reds: ['e, through composes in a CSS Module', 'a composes that leads nowhere'],
  },
  {
    name: 'a file at the project root not taken for an entry of the App Router',
    edits: {
      graph: [
        ['if (!pages.has(entry)) graph', "if (!pages.has(entry) && entry.includes('/app/')) graph"],
      ],
    },
    reds: ['f, from a file at the project root'],
  },
  {
    name: 'a stylesheet that was not read as CSS taken for quiet',
    edits: {
      'app-router-css': [
        [
          'if (css === undefined || named === undefined) return false',
          'if (css === undefined || named === undefined) return true',
        ],
      ],
    },
    reds: [
      'i, the stylesheet that holds the atoms',
      'l, a stylesheet that does not parse',
      'a Sass file',
    ],
  },
  {
    name: 'a stylesheet that was not found, or is another site’s, taken for quiet',
    edits: {
      'app-router-css': [
        [NAMED, ''],
        ['isWhole && ', ''],
        [" && outcome !== 'cannot-tell'", ''],
      ],
    },
    reds: [
      'm, an @import that leads nowhere',
      'n, another site',
      'n, another site, no scheme',
      'n, an absolute path',
      'a composes that leads nowhere',
      'a composes with two sources',
      'u, an @value from another file',
      'v, @value from a file another @value names',
      'an :import() of another file',
      'an @icss-import of another file',
      'an @import with two candidates into a parent',
    ],
  },
  {
    name: 'Markdown taken for quiet',
    edits: { 'app-router-css': [['!graph.markdown.isDisjointFrom(reached) || ', '']] },
    reds: ['k, a Markdown file'],
  },
  {
    name: 'a file of an unknown kind taken for quiet',
    edits: { 'graph-walk': [['!isAssetFile(file)', 'file === String()']] },
    reds: ['o, a Less file'],
  },
  {
    name: 'an import of core’s stylesheet from code passed over',
    edits: {
      'graph-walk': [
        ['if (isStylesheetFile(resolved)) walk.graph.mayLoadNave.add(facts.file)\n', ''],
      ],
    },
    reds: ['g, a module imported later imports core'],
  },
  {
    name: 'an asset read as unknown',
    edits: ASSETS_UNKNOWN,
    reds: ASSETS.map((file) => `q, ${file}`),
  },
  {
    name: 'a byte order mark kept',
    edits: { 'app-router-css': [[String.raw`?.replace(/^\u{FEFF}/u, '')`, '']] },
    reds: [
      'a byte order mark ahead of a layer',
      'a byte order mark ahead of an @import into a layer of Nave',
      'a byte order mark in a stylesheet imported into a parent',
    ],
  },
  {
    name: 'a byte order mark kept in an imported stylesheet only',
    edits: {
      'app-router-css': [['undefined : cssOf(stylesheet)', 'undefined : textOf(stylesheet)']],
    },
    reds: ['a byte order mark in a stylesheet imported into a parent'],
  },
  {
    name: 'an @value from another file passed over',
    edits: { stylesheets: [['VALUE_FROM.test(params)', 'params === String()']] },
    reds: ['u, an @value from another file', 'v, @value from a file another @value names'],
  },
  {
    name: 'an @value from another file seen only when it is quoted',
    edits: { stylesheets: [[String.raw`|[\w-]+$)/`, ')/']] },
    reds: ['v, @value from a file another @value names'],
  },
  {
    name: 'every @value taken for one from another file',
    edits: { stylesheets: [['VALUE_FROM.test(params)', 'params !== String()']] },
    reds: ['w, values of its own'],
  },
  {
    name: 'a from inside a value taken for one that names a file',
    edits: { stylesheets: [[String.raw`[\w-]+$)/`, String.raw`[\w-]+)/`]] },
    reds: ['w, values of its own'],
  },
  {
    name: 'the second source of a composes passed over',
    edits: { stylesheets: [['.length > 2', '.length > 99']] },
    reds: ['a composes with two sources'],
  },
  {
    name: 'a composes with one source taken for one with two',
    edits: { stylesheets: [['.length > 2', '.length > 1']] },
    reds: ['each composes with one source, and an :export'],
  },
  {
    name: 'an :import() passed over',
    edits: { stylesheets: [[String.raw`/^:import\(/`, String.raw`/^:not-import\(/`]] },
    reds: ['an :import() of another file'],
  },
  {
    name: 'an :export taken for an :import()',
    edits: { stylesheets: [[String.raw`/^:import\(/`, '/^:(?:im|ex)port/']] },
    reds: ['each composes with one source, and an :export'],
  },
  {
    name: 'an @icss-import passed over',
    edits: { stylesheets: [["walkAtRules('icss-import'", "walkAtRules('not-icss-import'"]] },
    reds: ['an @icss-import of another file'],
  },
]

/**
 * Takes the Pages Router's entries for the App Router's.
 */
export const PAGES_COUNTED: Edits = { graph: [['if (!pages.has(entry)) graph', 'graph']] }
