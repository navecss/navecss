/**
 * What prune's README says of a linked folder, and what the changeset says of a linked entry file.
 * Each fact has a control: a scratch copy without it is reported by name.
 */
import { describe, expect, it } from 'vitest'

import type { Changeset } from './helpers/layer-order-changeset.ts'
import type { Fact } from './helpers/layer-order-placed-docs.ts'

import { shippedChangesetProse } from '../../core/test/helpers/released-changeset.ts'
import { changesetOf } from './helpers/layer-order-changeset.ts'
import { missingFacts, without } from './helpers/layer-order-placed-docs.ts'
import { headingsOf, PACKAGE_DIR, readmeOf, sectionOf } from './support/readme.ts'

const readme = readmeOf(PACKAGE_DIR)
const [firstParagraph = ''] = sectionOf(readme, headingsOf(readme), 'What it cannot see').split(
  /\n{2,}/u,
  1,
)

const README_FACTS: readonly Fact[] = [
  {
    subject: 'the files in a linked folder are not read',
    words:
      'The build does not read the files in a folder of `app/` or `pages/` that is a symbolic link either',
  },
  {
    subject: 'although Next.js serves its pages',
    words: 'although Next.js serves the pages in it',
  },
  { subject: 'so their atoms go in keep', words: 'list the atoms they use in `keep`.' },
]

describe('AC-layer-order-default-36: the README says that a linked folder is not read', () => {
  it('AC-layer-order-default-36: the first paragraph states each fact', () => {
    expect(missingFacts(firstParagraph, README_FACTS)).toEqual([])
  })

  it('AC-layer-order-default-36: control, removing any one fact is found', () => {
    for (const fact of README_FACTS) {
      expect(missingFacts(without(firstParagraph, fact), README_FACTS), fact.subject).toEqual([
        fact.subject,
      ])
    }
  })
})

const CHANGES: readonly Fact[] = [
  {
    subject: 'a linked entry’s imports resolve from the real file’s folder',
    words: 'its imports resolve from the folder that holds the real file.',
  },
  {
    subject: 'and from the link’s folder too',
    words:
      "They still resolve from the link's folder too, so no atom that shipped before goes missing.",
  },
  { subject: 'a build can ship more atoms', words: 'A build can now ship more atoms' },
  {
    subject: 'or stop on a call in a file now read',
    words: 'or stop on a `cx()` call in a file it now reads.',
  },
  {
    subject: 'with Turbopack a build that passed can stop, by default too',
    words:
      "A build that passed can now stop, by default too, if a linked file's layers are out of order.",
  },
  {
    subject: 'that is of the check on Turbopack',
    words:
      'With Turbopack, the `next build` layer order check now judges the stylesheets of such a file in the App Router.',
  },
  {
    subject: 'a linked folder is still not read',
    words: 'A folder in `app/` or `pages/` that is a symbolic link is still not read',
  },
]

const changeset = (): Changeset =>
  changesetOf(shippedChangesetProse, {
    pending: '.changeset/prune-linked-entry-files.md',
    directory: PACKAGE_DIR,
    name: '@navecss/prune',
    opens: '`withNave()` now reads a page, layout or other entry file that is a symbolic link',
  })

describe('AC-layer-order-default-36: a prune minor that says what a linked entry file changes', () => {
  it('AC-layer-order-default-36: it bumps prune minor and nothing else', () => {
    expect(changeset().bumps).toEqual({ '@navecss/prune': 'minor' })
  })

  it('AC-layer-order-default-36: it states each change', () => {
    expect(missingFacts(changeset().text, CHANGES)).toEqual([])
  })

  it('AC-layer-order-default-36: control, a changeset without any one of its facts is found', () => {
    const { text } = changeset()
    for (const fact of CHANGES) {
      expect(missingFacts(without(text, fact), CHANGES), fact.subject).toEqual([fact.subject])
    }
  })
})
