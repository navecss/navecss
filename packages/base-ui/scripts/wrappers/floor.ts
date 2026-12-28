/**
 * What the wrappers declare must hold under every Base UI the package supports, and the generator
 * reads the current one. This reads the floor as well and narrows the current declarations to what
 * both agree on: a type namespace keeps the members the floor declares, with the type parameters
 * the floor gives them, the type-only members of a component's namespace are kept the same way,
 * and a part the floor does not have is left out, whatever kind of part it is: an app on the floor
 * that imports a wrapper reading it fails to build, since a bundler treats a missing member of Base
 * UI's module as an error. The parts left out are listed in `test/support/left-out.ts`, and the
 * export checks red on any part Base UI has that the package neither carries nor lists there.
 *
 * A subpath Base UI added after the floor is held to the version it came in instead. That is the
 * current one, so its declarations are taken as they are.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import type { PartTypes, SubpathTypes } from './read-types.ts'

import { readBaseUiTypes } from './read-types.ts'
import { LATER_SUBPATHS } from './subpaths.ts'

const sharedPart = (part: PartTypes, atFloor: PartTypes | undefined): PartTypes | undefined => {
  if (atFloor === undefined) {
    return undefined
  }
  const members = atFloor.members.filter((member) =>
    part.members.some((current) => current.name === member.name),
  )
  return { ...part, members }
}

const sharedSubpath = (current: SubpathTypes, atFloor: SubpathTypes | undefined): SubpathTypes => {
  if (atFloor === undefined) {
    throw new Error(`${current.subpath} is not declared at the floor Base UI`)
  }
  return {
    ...current,
    parts: current.parts.flatMap(
      (part) =>
        sharedPart(
          part,
          atFloor.parts.find((candidate) => candidate.name === part.name),
        ) ?? [],
    ),
    typeMembers: atFloor.typeMembers.filter((member) =>
      current.typeMembers.some((candidate) => candidate.name === member.name),
    ),
  }
}

const minorOf = (version: string): string => version.split('.', 2).join('.')

const currentVersion = (): string => {
  const manifest = fileURLToPath(
    new URL('../../node_modules/@base-ui/react/package.json', import.meta.url),
  )
  return (JSON.parse(readFileSync(manifest, 'utf8')) as { version: string }).version
}

/**
 * The subpaths newer than the floor. Throws once the current Base UI is a later minor than the one
 * a subpath came in: from then on its declarations have to be narrowed to that version's, as the
 * other subpaths' are to the floor's.
 */
export const readLaterTypes = (
  later: Readonly<Record<string, string>> = LATER_SUBPATHS,
  current: string = currentVersion(),
): SubpathTypes[] => {
  for (const [subpath, version] of Object.entries(later)) {
    if (minorOf(version) !== minorOf(current)) {
      throw new Error(
        `${subpath} came in Base UI ${version} and the current one is ${current}: narrow its declarations to ${version}`,
      )
    }
  }
  return readBaseUiTypes('current', Object.keys(later))
}

/**
The declarations of every subpath, narrowed to what the current and the floor Base UI both declare.
 */
export const readSharedTypes = (): SubpathTypes[] => {
  const atFloor = readBaseUiTypes('floor')
  return readBaseUiTypes('current').map((subpath) =>
    sharedSubpath(
      subpath,
      atFloor.find((candidate) => candidate.subpath === subpath.subpath),
    ),
  )
}
