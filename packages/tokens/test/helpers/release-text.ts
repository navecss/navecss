/**
 * What a release says, read from the pending changeset while its file exists and from the
 * package's CHANGELOG once the version pull request has consumed it.
 */
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

export const REPO_ROOT = path.resolve(import.meta.dirname, '../../../..')
export const CHANGESETS = path.join(REPO_ROOT, '.changeset')

export const readRepo = (file: string): string => readFileSync(path.join(REPO_ROOT, file), 'utf8')

export const digestOf = (text: string): string =>
  createHash('sha256').update(text).digest('hex').slice(0, 16)

/**
 * The bumps a changeset's front matter names, by package.
 */
export const releasesOf = (changeset: string): Record<string, string> =>
  Object.fromEntries(
    (/^---\n([\s\S]*?)\n---/.exec(changeset)?.[1] ?? '')
      .split('\n')
      .map((line) => /^\s*(['"]?)(.+?)\1\s*:\s*(\S+)\s*$/.exec(line))
      .filter((match) => match !== null)
      .map((match) => [match[2] ?? '', match[3] ?? '']),
  )

/**
 * The bumps every pending changeset of a directory names, by package and by file.
 */
export const pendingReleases = (directory: string): Map<string, Record<string, string>> =>
  new Map(
    readdirSync(directory)
      .filter((file) => file.endsWith('.md') && file !== 'README.md')
      .map((file) => [file, releasesOf(readFileSync(path.join(directory, file), 'utf8'))]),
  )

export interface ReleaseNote {
  /**
   * The bump heading the note sits under in the CHANGELOG, or the one its front matter names.
   */
  readonly bump: string
  readonly isPending: boolean
  /**
   * The changeset's bytes while it is pending, the CHANGELOG entry without its indentation after.
   */
  readonly text: string
}

/**
 * The release note of `packageDir` whose changeset is `file` and whose text opens with `opening`,
 * or `undefined` when neither the changeset nor the CHANGELOG holds it.
 */
export function releaseNote(
  packageDir: string,
  file: string,
  opening: string,
): ReleaseNote | undefined {
  const pending = path.join(CHANGESETS, file)
  if (existsSync(pending)) {
    const text = readFileSync(pending, 'utf8')
    return {
      bump: releasesOf(text)[`@navecss/${packageDir}`] ?? '',
      isPending: true,
      text,
    }
  }
  const changelog = readRepo(`packages/${packageDir}/CHANGELOG.md`)
  for (const section of changelog.split(/^### /m).slice(1)) {
    const entry = section
      .split(/^- (?:[0-9a-f]{7,}: )?/m)
      .slice(1)
      .find((candidate) => candidate.startsWith(opening))
    if (entry !== undefined) {
      const bump = /^(\w+) Changes/.exec(section)?.[1]?.toLowerCase() ?? ''
      return { bump, isPending: false, text: entry.replaceAll(/^ {2}/gm, '') }
    }
  }
  return undefined
}
