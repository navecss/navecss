/**
 * What prune's README, the changeset and the printed texts say of a build where the check reads
 * nothing from a page: the App Router has a page and the build wrote no page's manifest, a page's
 * manifest gives no route, or its lists have a shape the package does not read. Each fact has a
 * control: a scratch copy without it is reported by name.
 */
import { describe, expect, it } from 'vitest'

import type { Changeset } from './helpers/layer-order-changeset.ts'
import type { Fact, Removed } from './helpers/layer-order-placed-docs.ts'

import { shippedChangesetProse } from '../../core/test/helpers/released-changeset.ts'
import * as stops from '../src/layer-order-stops.ts'
import * as texts from '../src/layer-order-texts.ts'
import { changesetOf } from './helpers/layer-order-changeset.ts'
import { LAYER_ORDER } from './helpers/layer-order-parity.ts'
import { flat, missingFacts, statedAgain, without } from './helpers/layer-order-placed-docs.ts'
import { headingsOf, PACKAGE_DIR, readmeOf, sectionOf } from './support/readme.ts'

const readme = readmeOf(PACKAGE_DIR)
const section = flat(sectionOf(readme, headingsOf(readme), 'Layer order'))

const README_FACTS: readonly Fact[] = [
  {
    subject: 'a route handler is not checked, and an app that holds only handlers prints nothing',
    words:
      'A build with no App Router page of its own prints nothing, even when its App Router holds route handlers.',
  },
  {
    subject: 'and stops nothing under the opt-in',
    words:
      'An app with no App Router page still passes, with that flag set too: a route handler has no page to check.',
  },
  {
    subject: 'a page and no page’s manifest: it warns once',
    words:
      'If the build wrote none of those files while your App Router has pages, it warns once that nothing was checked.',
  },
  {
    subject: 'which --debug-build-paths can cause, with nothing to report',
    words:
      'Report that too, unless `--debug-build-paths` limited the build to paths with no App Router page.',
  },
  {
    subject: 'and stops under the opt-in, with the same cause',
    words:
      'the build wrote none of those files while your App Router has pages (unless `--debug-build-paths` left those pages out)',
  },
  {
    subject: 'every warning stops the build under the opt-in',
    words:
      "With `withNave(nextConfig, { uncheckedLayerOrder: 'error' })`, each warning above stops",
  },
  {
    subject: 'a file that gives no route is named',
    words:
      "If the build can read no route from one of the files in which Next.js lists App Router pages' stylesheets, it checks none of the routes in that file, whatever CSS they use, and warns once, naming each such file",
  },
  {
    subject: 'one that names no page and one whose list has an unknown shape are among them',
    words:
      'That is a file it cannot read, one whose list has a shape this package does not know, or one that names no page.',
  },
  {
    subject: 'a list that reads as empty is silent under both values',
    words:
      'One case is silent under both values: a list that reads as empty cannot be told from a route with no CSS.',
  },
  {
    subject: 'experimental.inlineCss stays silent by default',
    words: '`experimental.inlineCss`. With it set, the check does not run and prints nothing',
  },
]

/**
 * What the README said when these builds were silent by default.
 */
const NO_LONGER: readonly Removed[] = [
  {
    subject: 'a list in an unknown shape passes in silence',
    pattern: /shape this package does not (?:read|know)[^.]*passes in silence/iu,
    sentence: 'A route whose list has a shape this package does not read passes in silence too.',
  },
  {
    subject: 'one of the three is named only under the opt-in',
    pattern:
      /\bonly (?:under|with) `(?:uncheckedLayerOrder: )?'error'`|\bnamed\b(?=[^.]*\b(?:only|alone)\b)[^.]*`(?:uncheckedLayerOrder: )?'error'`/iu,
    sentence: "A file that names no page is named only under `'error'`.",
  },
  {
    subject: 'the default says nothing of one of the three',
    pattern: /(?:by default|under `'warn'`),? (?:it|the build) (?:prints|says) nothing/iu,
    sentence: 'When no such file was written, by default the build prints nothing.',
  },
  {
    subject: 'an app of route handlers can be warned',
    pattern: /holds only route handlers[^.]*\bwarn/iu,
    sentence: 'An app whose App Router holds only route handlers is warned once.',
  },
]

describe('AC-layer-order-default-21: the README states the three signs and who is silent', () => {
  it('AC-layer-order-default-21: it states each fact', () => {
    expect(missingFacts(section, README_FACTS)).toEqual([])
  })

  it('AC-layer-order-default-21: it says of none of the three that the default is silent on it', () => {
    expect(statedAgain(section, NO_LONGER)).toEqual([])
  })

  it('AC-layer-order-default-21: control, removing any one fact, or adding any one statement, is found', () => {
    for (const fact of README_FACTS) {
      expect(missingFacts(without(section, fact), README_FACTS), fact.subject).toEqual([
        fact.subject,
      ])
    }
    for (const { subject, sentence } of NO_LONGER) {
      expect(statedAgain(`${section} ${sentence}`, NO_LONGER), subject).toEqual([subject])
    }
  })
})

const CHANGES: readonly Fact[] = [
  {
    subject: 'with nothing set, a build can print a warning it did not',
    words:
      '`withNave()` now warns in three cases where the `next build` layer order check read nothing and said nothing',
  },
  {
    subject: 'the first sign: pages and no page’s manifest',
    words:
      'your App Router has pages and the build wrote none of the files in which Next.js lists their stylesheets',
  },
  { subject: 'the second: a file that names no page', words: 'one of those files names no page' },
  {
    subject: 'the third: a list in an unknown shape',
    words: 'or its list has a shape this package does not know',
  },
  {
    subject: '--debug-build-paths can be the cause of the first',
    words:
      'The first also happens when `--debug-build-paths` limits a build to paths with no App Router page',
  },
  {
    subject: 'the false warning on an app of route handlers is gone',
    words:
      'An app whose App Router holds only route handlers is no longer warned that its layer order could not be read',
  },
  {
    subject: 'what can newly stop under the opt-in',
    words:
      "Under `uncheckedLayerOrder: 'error'`, a build that passed can now stop on a list whose shape this package does not know.",
  },
  { subject: 'nothing stops by default', words: 'By default none of this stops a build.' },
  {
    subject: 'the other two already stopped under the opt-in',
    words: 'The other two cases already stopped it.',
  },
]

const changeset = (): Changeset =>
  changesetOf(shippedChangesetProse, {
    pending: '.changeset/layer-order-page-manifests-prune.md',
    directory: PACKAGE_DIR,
    name: '@navecss/prune',
    opens:
      '`withNave()` now warns in three cases where the `next build` layer order check read nothing',
  })

describe('AC-layer-order-default-22: a prune minor that names the three signs and the warning that is gone', () => {
  it('AC-layer-order-default-22: it bumps prune minor and nothing else', () => {
    expect(changeset().bumps).toEqual({ '@navecss/prune': 'minor' })
  })

  it('AC-layer-order-default-22: it states each change', () => {
    expect(missingFacts(changeset().text, CHANGES)).toEqual([])
  })

  it('AC-layer-order-default-22: control, a changeset without any one of its facts is found', () => {
    const { text } = changeset()
    for (const fact of CHANGES) {
      expect(missingFacts(without(text, fact), CHANGES), fact.subject).toEqual([fact.subject])
    }
  })
})

const LISTED = ['/sentinel-one (app/sentinel/loading)', '/sentinel-two (app/sentinel/@side/page)']
const VERSION = '99.98.97-sentinel'

/**
 * Every warning of the check, by the function that writes it.
 */
const WARNINGS = {
  nextExternalImport: texts.nextExternalImport(LISTED),
  nextMissingFile: texts.nextMissingFile(LISTED, '.next'),
  nextNoManifest: texts.nextNoManifest(VERSION),
  nextOtherEntry: texts.nextOtherEntry(LISTED),
  nextSomeLayers: texts.nextSomeLayers(LISTED),
  nextUnreadableManifest: texts.nextUnreadableManifest(LISTED, '.next', VERSION),
  nextUnreadableVersion: texts.nextUnreadableVersion(VERSION),
}

/**
 * Each text this check adds or changes under both values, with the slots it holds. A warning with
 * no stop is `undefined`, which the test below refuses.
 */
const PAIRS: Readonly<
  Record<string, { slots: readonly string[]; stop: string | undefined; warning: string }>
> = {
  'a stylesheet outside the layouts and page': {
    slots: LISTED,
    stop: stops.nextOtherEntryStop(LISTED),
    warning: texts.nextOtherEntry(LISTED),
  },
  'no page’s manifest': {
    slots: [VERSION],
    stop: stops.nextNoManifestStop(VERSION),
    warning: texts.nextNoManifest(VERSION),
  },
}

/**
 * What is wrong with a pair: a slot left out, a value that is not filled in, the option named by the
 * warning, or a stop that does not open with it.
 */
function faultsOf({ slots, stop = '', warning }: (typeof PAIRS)[string]): string[] {
  const OPENS = "withNave(): with uncheckedLayerOrder: 'error', the build stops because "
  return [
    ...slots.filter((slot) => !warning.includes(slot)).map((slot) => `the warning lacks ${slot}`),
    ...slots.filter((slot) => !stop.includes(slot)).map((slot) => `the stop lacks ${slot}`),
    ...(/undefined|\$\{/u.test(warning + stop) ? ['a value is not filled in'] : []),
    ...(warning.includes('uncheckedLayerOrder') ? ['the warning names the option'] : []),
    ...(stop.startsWith(OPENS) ? [] : ['the stop does not open with the option and its value']),
  ]
}

describe('AC-layer-order-default-23: every new or changed text has both forms, and the two say the same', () => {
  it.each(Object.entries(PAIRS))(
    'AC-layer-order-default-23: %s: every slot is filled, the warning does not name the option and the stop opens with it',
    (_name, pair) => {
      expect(faultsOf(pair)).toEqual([])
    },
  )

  it('AC-layer-order-default-23: control, a warning with no stop, or a stop with no warning, is found', () => {
    for (const pair of Object.values(PAIRS)) {
      expect(faultsOf({ ...pair, warning: '' })).toEqual(
        pair.slots.map((slot) => `the warning lacks ${slot}`),
      )
      expect(faultsOf({ ...pair, stop: undefined })).toContain(
        'the stop does not open with the option and its value',
      )
    }
  })

  it('AC-layer-order-default-23: the warning and the stop of a build with no page’s manifest give the same cause and the same report instruction', () => {
    const { stop, warning } = PAIRS['no page’s manifest']!
    const SAID = [
      'the layer order was not checked on any App Router route: your App Router has pages, and the build wrote none of the files in which Next.js lists their stylesheets where this package looks for them.',
      'If --debug-build-paths limited this build to paths with no App Router page, that is why, and there is nothing to report: build without it to check them',
      `Otherwise, report it to @navecss/prune with this output: this build ran Next.js ${VERSION}.`,
    ]

    for (const words of SAID) {
      expect(warning).toContain(words)
      expect(stop).toContain(words)
    }
  })

  it('AC-layer-order-default-23: the warnings stay different, and the two that share the first step of their fix differ in their reason', () => {
    const STEP = 'Make @navecss/core/layers the first import of each'
    const sharing = Object.entries(WARNINGS).flatMap(([name, text]) =>
      text.includes(STEP) ? [name] : [],
    )
    const reasonOf = (text: string): string => text.slice(0, text.indexOf(STEP))

    expect(new Set(Object.values(WARNINGS)).size).toBe(Object.keys(WARNINGS).length)
    expect(sharing).toEqual(['nextOtherEntry', 'nextSomeLayers'])
    expect(reasonOf(WARNINGS.nextOtherEntry)).not.toBe(reasonOf(WARNINGS.nextSomeLayers))
  })

  it('AC-layer-order-default-20: each warning opens in a way the comparison of the two values looks for, so it leaves none out', () => {
    const written = Object.keys(texts).filter((name) => /^next(?!Inversion)/u.test(name))

    expect(written.toSorted((a, b) => a.localeCompare(b))).toEqual(Object.keys(WARNINGS))
    expect(Object.values(WARNINGS).filter((text) => !LAYER_ORDER.test(text))).toEqual([])
  })
})
