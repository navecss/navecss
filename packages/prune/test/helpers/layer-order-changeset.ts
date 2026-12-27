/**
 * A changeset of the layer order check, read from its own file while it is pending and from the
 * package's changelog once a release has consumed it. Not a test file and registers no tests.
 */
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

import type { shippedChangesetProse } from '../../../core/test/helpers/released-changeset.ts'

import { changelogEntries } from '../../../core/test/helpers/released-changeset.ts'
import { REPO_ROOT } from '../support/readme.ts'
import { flat } from './layer-order-placed-docs.ts'

export interface Changeset {
  readonly bumps: Readonly<Record<string, string>>
  readonly text: string
}

/**
 * A changeset of the change, or, once a release has consumed it, the entry it wrote in the
 * package's changelog: its text, and the bump of each package it names.
 * `read` is `shippedChangesetProse`: a test file that names a changeset imports it itself, so the
 * sweep over the tests sees that the changeset is not opened by path.
 */
export function changesetOf(
  read: typeof shippedChangesetProse,
  input: {
    readonly directory: string
    readonly name: string
    readonly opens: string
    readonly pending: string
  },
): Changeset {
  const { directory, name, opens, pending } = input
  const file = path.join(REPO_ROOT, pending)
  const changelog = path.join(directory, 'CHANGELOG.md')
  const text = flat(read(file, changelog, opens))
  if (existsSync(file)) {
    const front = /^---\n([\s\S]*?)\n---\n/u.exec(readFileSync(file, 'utf8'))?.[1] ?? ''
    const bumps = front.matchAll(/^'(.+)': (\w+)$/gmu).map((match) => [match[1]!, match[2]!])
    return { bumps: Object.fromEntries(bumps) as Record<string, string>, text }
  }
  const kind = changelogEntries(readFileSync(changelog, 'utf8')).find((entry) =>
    entry.text.startsWith(opens),
  )?.kind
  return { bumps: { [name]: kind?.replace(' Changes', '').toLowerCase() ?? 'none' }, text }
}
