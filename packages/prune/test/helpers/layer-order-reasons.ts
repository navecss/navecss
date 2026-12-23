/**
 * The reasons the layer order check gives for a route or a file it did not check, each with its text
 * under either value of `uncheckedLayerOrder`, and the reading back of a printed text into its
 * reason and what it lists. Not a test file and registers no tests.
 */
import type { UncheckedLayerOrder } from '../../src/layer-order.ts'

import {
  nextExternalImportStop,
  nextMissingFileStop,
  nextNoManifestStop,
  nextOtherEntryStop,
  nextSomeLayersStop,
  nextUnreadableManifestStop,
  nextUnreadableVersionStop,
} from '../../src/layer-order-stops.ts'
import {
  nextExternalImport,
  nextMissingFile,
  nextNoManifest,
  nextOtherEntry,
  nextSomeLayers,
  nextUnreadableManifest,
  nextUnreadableVersion,
} from '../../src/layer-order-texts.ts'

export type Reason =
  'external' | 'missing' | 'no manifest' | 'other' | 'some' | 'unreadable' | 'version'

/**
 * What a text holds beside the routes or files it lists: the build directory and the version of
 * Next.js.
 */
export interface Slots {
  readonly dist: string
  readonly version: string
}

const REASONS: Readonly<
  Record<Reason, Record<UncheckedLayerOrder, (listed: readonly string[], slots: Slots) => string>>
> = {
  external: { warn: nextExternalImport, error: nextExternalImportStop },
  missing: {
    warn: (listed, { dist }) => nextMissingFile(listed, dist),
    error: (listed, { dist }) => nextMissingFileStop(listed, dist),
  },
  'no manifest': {
    warn: (_listed, { version }) => nextNoManifest(version),
    error: (_listed, { version }) => nextNoManifestStop(version),
  },
  other: { warn: nextOtherEntry, error: nextOtherEntryStop },
  some: { warn: nextSomeLayers, error: nextSomeLayersStop },
  unreadable: {
    warn: (listed, { dist, version }) => nextUnreadableManifest(listed, dist, version),
    error: (listed, { dist, version }) => nextUnreadableManifestStop(listed, dist, version),
  },
  version: {
    warn: (_listed, { version }) => nextUnreadableVersion(version),
    error: (_listed, { version }) => nextUnreadableVersionStop(version),
  },
}

/**
 * The text of a reason under a value of the option, with its slots filled.
 */
export function textOf(
  reason: Reason,
  value: UncheckedLayerOrder,
  listed: readonly string[],
  slots: Slots,
): string {
  return REASONS[reason][value](listed, slots)
}

const LISTING =
  /(?:on \d+ App Router routes?|from which the build could read no route): (.*?)\. (?:Each|Their|Next\.js) /u

/**
 * The reason and the slots of one text the check printed under a value of the option, read by
 * calling each reason's own text with the slots the text lists: a text that is none of them, byte
 * for byte, fails.
 */
export function saidIn(text: string, value: UncheckedLayerOrder, slots: Slots): string {
  // Every item but the first opens as the first does: with a slash, or with the build's directory.
  const listed = LISTING.exec(text)?.[1]?.split(/, (?=\/|server\/)/u)
  const reason = (Object.keys(REASONS) as Reason[]).find(
    (name) => textOf(name, value, listed ?? [], slots) === text,
  )
  if (reason === undefined) throw new Error(`no reason prints this under '${value}': ${text}`)
  return `${reason}: ${(listed ?? []).join(' | ')}`
}
