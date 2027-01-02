/**
 * Each rule for a project whose links loop, as an edit of the source that takes it out or bends it,
 * and the rows that catch it. Not a test file and registers no tests.
 */
import type { Edits } from './source-variant.ts'

import { TURBOPACK_ROWS } from './looping-rows.ts'

/**
 * A rule taken out or bent, and the rows that red.
 */
export interface Mutant {
  readonly edits: Edits
  readonly name: string
  readonly reds: readonly string[]
  readonly what: string
}

export const TURBOPACK_MUTANTS: readonly Mutant[] = [
  {
    name: 'D-holder-declared',
    what: 'the folder that holds the link is still declared',
    edits: { messages: [['.filter((directory) => !unlisted.has(directory))', '']] },
    reds: [
      'a',
      'a, project m',
      'f',
      'f, project g',
      'f, with a page extension of its own in the config',
      'h',
      'h, project k',
      'l',
      'o',
      'r',
      'r, also imported by its real path',
      'r, a folder of components reached through a link',
    ],
  },
  {
    name: 'D-depth-kept',
    what: '`**/*` stays above the loop',
    edits: {
      messages: [
        [
          "return alone.has(directory) ? [] : [{ path: directory, glob: '*' }]",
          'return [{ path: directory, glob }]',
        ],
      ],
    },
    reds: [
      'h',
      'h, project i',
      'h, project j',
      'h, project k',
      'h, project k with the link two folders further down',
      'l',
      'r',
      'r, also imported by its real path',
      't',
    ],
  },
  {
    name: 'D-always-star',
    what: 'no directory is declared at every depth',
    edits: { messages: [[' || !isUnfinished(directory)', '']] },
    reds: TURBOPACK_ROWS.map(({ row }) => row),
  },
  {
    name: 'D-ancestor-only',
    what: 'only a link to a folder above counts',
    edits: { 'link-loops': [['[...inside, ...linked].some(', 'inside.some(']] },
    reds: ['h, project i', 'r', 'r, also imported by its real path'],
  },
  {
    name: 'D-real-loop-only',
    what: 'a link to a folder above does not count by itself',
    edits: { 'link-loops': [['isStoppedByLinkBack: true', 'isStoppedByLinkBack: false']] },
    reds: ['h, project k', 'h, project k with the link two folders further down'],
  },
  {
    name: 'D-package-skipped',
    what: 'the search skips installed packages',
    edits: {
      'link-loops': [
        ['isSkipped: () => false', 'isSkipped: (folder) => packageFolderOf(folder) !== undefined'],
      ],
    },
    reds: ['h, project j'],
  },
  {
    name: 'D-names-left-out',
    what: 'the files an import could resolve to are not named',
    edits: { 'input-records': [['[...MODULE_EXTENSIONS].map(', '[].map(']] },
    reds: [
      'a',
      'a, project m',
      'h',
      'h, project k',
      'o',
      'r',
      'r, also imported by its real path',
      'r, a folder of components reached through a link',
    ],
  },
  {
    name: 'D-root-names-left-out',
    what: 'the files Next.js runs by their name are not named',
    edits: {
      entries: [['candidates: [...ROOT_CONVENTIONS].flatMap(', 'candidates: [].flatMap(']],
    },
    reds: ['f', 'f, project g', 'f, with a page extension of its own in the config'],
  },
  {
    name: 'D-folder-named',
    what: 'a folder is named as a file',
    edits: { messages: [['.filter((file) => canBeNamed(file))', '']] },
    reds: ['o'],
  },
  {
    name: 'D-dot-counted',
    what: 'a link whose name starts with a dot counts',
    edits: { 'link-loops': [["entries.filter(({ name }) => !name.startsWith('.'))", 'entries']] },
    reds: ['q', 't'],
  },
  {
    name: 'D-named-through-link',
    what: 'the files are named by the path through the link',
    edits: { messages: [['isLinked ? real : directory', 'directory']] },
    reds: ['r, a folder of components reached through a link'],
  },
  {
    name: 'D-last-candidates-only',
    what: 'of two paths to one folder, the files of the last are named',
    edits: { messages: [['[...known, ...candidates]', 'candidates']] },
    reds: ['r, also imported by its real path'],
  },
]
