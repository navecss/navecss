/**
 * What prune's README no longer says of a linked folder, and what the changeset says of one. Each
 * fact has a control: a scratch copy without it is reported by name, and so is one that still says
 * a linked folder is not read.
 */
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { Changeset } from './helpers/layer-order-changeset.ts'
import type { Fact, Removed } from './helpers/layer-order-placed-docs.ts'

import { shippedChangesetProse } from '../../core/test/helpers/released-changeset.ts'
import { changesetOf } from './helpers/layer-order-changeset.ts'
import { missingFacts, statedAgain, without } from './helpers/layer-order-placed-docs.ts'
import { headingsOf, PACKAGE_DIR, readmeOf, REPO_ROOT, sectionOf } from './support/readme.ts'

/**
 * That a linked folder is not read, as the README and the changeset of linked files said it.
 */
const NOT_READ: readonly Removed[] = [
  {
    subject: 'the files in a linked folder are not read',
    pattern: /does not read the files in a folder of [^.]*symbolic link/iu,
    sentence:
      'The build does not read the files in a folder of `app/` or `pages/` that is a symbolic link either, although Next.js serves the pages in it: list the atoms they use in `keep`.',
  },
  {
    subject: 'a linked folder is still not read',
    pattern: /folder in [^.]*symbolic link is (?:still )?not read/iu,
    sentence: 'A folder in `app/` or `pages/` that is a symbolic link is still not read.',
  },
]

const readme = readmeOf(PACKAGE_DIR)
const cannotSee = sectionOf(readme, headingsOf(readme), 'What it cannot see')

/**
 * The pending changesets, by name.
 */
function pendingChangesets(): Record<string, string> {
  const directory = path.join(REPO_ROOT, '.changeset')
  const names = readdirSync(directory).filter((name) => /^(?!README).*\.md$/u.test(name))
  return Object.fromEntries(
    names.map((name) => [name, readFileSync(path.join(directory, name), 'utf8')]),
  )
}

describe('no document says that a linked folder is not read', () => {
  it('AC-layer-order-default-46: the README', () => {
    expect(cannotSee).not.toBe('')
    expect(statedAgain(readme, NOT_READ)).toEqual([])
  })

  it('AC-layer-order-default-46: any pending changeset', () => {
    const stated = Object.entries(pendingChangesets()).filter(
      ([, text]) => statedAgain(text, NOT_READ).length > 0,
    )

    expect(stated.map(([name]) => name)).toEqual([])
  })

  it('AC-layer-order-default-46: control, each of the two sentences put back is found', () => {
    for (const { sentence, subject } of NOT_READ) {
      expect(statedAgain(`${cannotSee}\n\n${sentence}`, NOT_READ)).toEqual([subject])
    }
  })
})

const CHANGES: readonly Fact[] = [
  {
    subject: 'the entry files in a linked folder are read',
    words:
      'now reads the pages, layouts and other entry files in a folder of `app/` or `pages/` that is a symbolic link to a folder, as `next build` does.',
  },
  { subject: 'and their atoms ship', words: 'The atoms they use ship' },
  { subject: 'a build can ship more atoms', words: 'A build can now ship more atoms' },
  {
    subject: 'or stop on a call or an import in a file now read',
    words: 'or stop on a `cx()` call or an import in a file it now reads.',
  },
  {
    subject: 'with Turbopack the check judges their stylesheets',
    words:
      'With Turbopack, the `next build` layer order check now judges the stylesheets of these files in the App Router.',
  },
  {
    subject: 'and a build that passed can stop, by default too',
    words: 'A build that passed can now stop, by default too, if their layers are out of order.',
  },
  {
    subject: 'a project with no linked folder builds as before',
    words: 'a project with no linked folder in `app/` or `pages/` builds as before.',
  },
  {
    subject: 'one whose root folder is itself the link does not',
    words: 'when `app/`, `pages/`, `src/app/`, `src/pages/` or `src/` is itself the link',
  },
]

const changeset = (): Changeset =>
  changesetOf(shippedChangesetProse, {
    pending: '.changeset/prune-linked-folders.md',
    directory: PACKAGE_DIR,
    name: '@navecss/prune',
    opens: '`withNave()` now reads the pages, layouts and other entry files in a folder',
  })

describe('a prune minor that says what a linked folder changes', () => {
  it('AC-layer-order-default-46: it bumps prune minor and nothing else', () => {
    expect(changeset().bumps).toEqual({ '@navecss/prune': 'minor' })
  })

  it('AC-layer-order-default-46: it states each change', () => {
    expect(missingFacts(changeset().text, CHANGES)).toEqual([])
  })

  it('AC-layer-order-default-46: control, a changeset without any one of its facts is found', () => {
    const { text } = changeset()
    for (const fact of CHANGES) {
      expect(missingFacts(without(text, fact), CHANGES), fact.subject).toEqual([fact.subject])
    }
  })
})
