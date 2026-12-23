/**
 * The warning and the stop for a stylesheet that a template, a boundary or a slot brings: each
 * gives the reason that is left, the fix that clears it in both its steps, and none of the
 * statements the check has made false.
 */
import { describe, expect, it } from 'vitest'

import type { Fact } from './helpers/layer-order-placed-docs.ts'

import { nextOtherEntryStop, nextSomeLayersStop } from '../src/layer-order-stops.ts'
import { nextOtherEntry, nextSomeLayers } from '../src/layer-order-texts.ts'
import {
  flat,
  missingFacts,
  REMOVED,
  statedAgain,
  without,
} from './helpers/layer-order-placed-docs.ts'
import { headingsOf, PACKAGE_DIR, readmeOf, sectionOf } from './support/readme.ts'

const ONE = ['/only (app/only/loading)']
const THREE = ['/a (app/template)', '/b (app/b/error, app/b/loading)', '/c (app/@side/page)']
const README_LINK = 'https://github.com/navecss/navecss/tree/main/packages/prune#layer-order'

const TEXTS = [
  ['the warning, one route', nextOtherEntry(ONE), ONE],
  ['the warning, three routes', nextOtherEntry(THREE), THREE],
  ['the stop, one route', nextOtherEntryStop(ONE), ONE],
  ['the stop, three routes', nextOtherEntryStop(THREE), THREE],
] as const

const FACTS: readonly Fact[] = [
  {
    subject: 'the entry is neither a layout nor the page',
    words: 'Each entry beside a route is neither a layout nor the page',
  },
  {
    subject: 'its stylesheet registers one of Nave’s layers, a bare parent included',
    words:
      "has a stylesheet that registers one of Nave's layers (a bare @layer tokens or @layer components counts)",
  },
  {
    subject: 'the layouts above it do not register all seven first, outside any condition',
    words:
      'The layouts above that entry, if any, do not register all seven first, outside any condition',
  },
  {
    subject: 'the first step: the layers import first in the root layout',
    words: "Make @navecss/core/layers the first import of each route's root layout.",
  },
  {
    subject: 'the second step, for an entry above the root layout, beside the first',
    words:
      "If the entry is above the root layout, as app/template is above app/(shop)/layout, open that stylesheet with @import url('@navecss/core/layers'); too.",
  },
  { subject: 'the README link', words: README_LINK },
]

/**
 * What a text must not say, beside the statements removed from every document: that a stylesheet
 * could not be read, or that the second step stands in for the first.
 */
const NOT_SAID = [
  ...REMOVED,
  {
    subject: 'the stylesheet could not be read',
    pattern: /could not be read|is missing|is not in the build|from another site/iu,
    sentence: 'It registers one of the layers, or could not be read.',
  },
  {
    subject: 'the @import stands in for the first step',
    pattern: /@import[^.]*;? instead/iu,
    sentence: "Open that stylesheet with @import url('@navecss/core/layers'); instead.",
  },
]

describe('AC-layer-order-default-07: the texts give the reason that is left and the fix that works', () => {
  it.each(TEXTS)(
    'AC-layer-order-default-07: %s states each fact and lists each route',
    (_name, text, listed) => {
      expect(missingFacts(text, FACTS)).toEqual([])
      expect(text).toContain(
        `${listed.length} App Router ${listed.length === 1 ? 'route' : 'routes'}: ${listed.join(', ')}.`,
      )
    },
  )

  it.each(TEXTS)('AC-layer-order-default-07: %s makes no removed statement', (_name, text) => {
    expect(statedAgain(text, NOT_SAID)).toEqual([])
  })

  it('AC-layer-order-default-07: the stop is the warning with the option’s clause put in, and nothing else', () => {
    const clause = nextSomeLayersStop(ONE).slice(
      0,
      nextSomeLayersStop(ONE).indexOf('the layer order was'),
    )

    expect(clause).toBe("withNave(): with uncheckedLayerOrder: 'error', the build stops because ")
    expect(nextSomeLayers(ONE).startsWith('withNave(): the layer order was')).toBe(true)
    for (const listed of [ONE, THREE]) {
      expect(nextOtherEntryStop(listed)).toBe(
        nextOtherEntry(listed).replace('withNave(): ', () => clause),
      )
    }
  })

  it('AC-layer-order-default-07: control, a text that lacks a fact, or makes any one removed statement, is found', () => {
    const text = nextOtherEntry(ONE)

    for (const fact of FACTS) {
      expect(missingFacts(without(text, fact), FACTS), fact.subject).toContain(fact.subject)
    }
    for (const { subject, sentence } of NOT_SAID) {
      expect(statedAgain(`${text} ${sentence}`, NOT_SAID), subject).toContain(subject)
    }
  })
})

describe('AC-layer-order-default-07: prune’s README gives the same reason and fix', () => {
  const readme = readmeOf(PACKAGE_DIR)
  const section = flat(sectionOf(readme, headingsOf(readme), 'Layer order'))

  it('AC-layer-order-default-07: it makes no removed statement', () => {
    expect(statedAgain(section)).toEqual([])
  })

  it('AC-layer-order-default-07: it gives both steps, the second beside the first', () => {
    const first = section.indexOf(
      'this clears it: make `@navecss/core/layers` the first import of the root layout.',
    )
    const second = section.indexOf('open its stylesheet with that `@import` too.')

    expect(first).toBeGreaterThan(-1)
    expect(second).toBeGreaterThan(first)
  })
})
