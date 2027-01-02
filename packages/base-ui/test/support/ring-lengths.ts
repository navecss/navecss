/**
 * Reading the ring's lengths out of a built sheet: the stylesheet's and each registry module's, and
 * what is wrong with them. The forms they are compared with are in `ring-forms.ts`.
 */
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import postcss from 'postcss'

import type { RoomRow } from './ring-forms.ts'

import { focusRingClasses } from './focus.ts'
import {
  BAND,
  BAND_RADIUS,
  BAND_RULE,
  BAR_ADMISSION,
  BAR_RULE,
  DIALOG,
  DIALOG_INSET,
  HOLDING_ROWS,
  PREFIX,
  RING_INSET,
  RING_LENGTH,
  RING_PROPERTY,
  RING_READ,
  RING_WIDTH,
  ROOM,
  THUMB,
  THUMB_RULE,
  VERTICAL_BAR_RULE,
} from './ring-forms.ts'
import { flatten, PACKAGE_DIR, readStylesheet } from './stylesheet.ts'

export interface SheetDeclaration {
  readonly owner: string
  readonly property: string
  /**
  The nested rules' selectors, joined, empty for the class's own declarations.
   */
  readonly rule: string
  readonly value: string
}

/**
 * A value or a selector on one line, with no space just inside a parenthesis: a registry module is
 * laid out by Prettier, which breaks a long one over several lines.
 */
export const oneLine = (text: string): string =>
  text.replaceAll(/\s+/g, ' ').replaceAll('( ', '(').replaceAll(' )', ')').trim()

/**
 * A registry module names its classes locally (`sliderThumb`); the stylesheet's own name for the
 * same class is the one the tables use.
 */
const packageClass = (owner: string): string =>
  owner.startsWith(PREFIX)
    ? owner
    : `${PREFIX}${owner.replaceAll(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`

/**
 * The declarations of a sheet's style rules, those of an `@property` left out.
 */
export const declarationsOf = (css: string): SheetDeclaration[] =>
  flatten(css)
    .filter(({ selectors }) => selectors.length > 0)
    .map(({ owner, property, selectors, value }) => ({
      owner: packageClass(owner),
      property,
      rule: selectors
        .slice(1)
        .map((selector) => oneLine(selector))
        .join(' '),
      value: oneLine(value),
    }))

interface RegistryItem {
  readonly files?: readonly { readonly content?: string; readonly path: string }[]
}

/**
 * The built registry's CSS Modules, by item name.
 */
export const registryModules = (): Map<string, string> => {
  const directory = path.join(PACKAGE_DIR, 'dist/registry')
  const modules = new Map<string, string>()
  for (const file of readdirSync(directory)) {
    const item = JSON.parse(readFileSync(path.join(directory, file), 'utf8')) as RegistryItem
    const module_ = item.files?.find(({ content, path: at }) => content && at.endsWith('.css'))
    if (module_?.content !== undefined) {
      modules.set(file.replaceAll(/^base-ui-|\.json$/g, '').replace(/\.json$/, ''), module_.content)
    }
  }
  return modules
}

/**
 * The stylesheet and every registry module, by name.
 */
export const builtSheets = (): [string, string][] => [
  ['styles.css', readStylesheet()],
  ...registryModules(),
]

const said = ({ owner, property, rule, value }: SheetDeclaration): string =>
  `${owner}${rule === '' ? '' : ` ${rule}`} ${property}: ${value}`

/**
 * The band's and the bar's own geometry, by part, rule and property.
 */
const RING_GEOMETRY: ReadonlyMap<string, string> = new Map([
  [`${BAND} ${BAND_RULE} border-radius`, BAND_RADIUS],
  [`${BAND} ${BAND_RULE} border-width`, RING_READ],
  [`${BAND} ${BAND_RULE} inset`, RING_INSET],
  [`${THUMB} ${BAR_RULE} inset-inline`, RING_INSET],
  [`${THUMB} ${THUMB_RULE} outline-width`, RING_READ],
  [`${THUMB} ${VERTICAL_BAR_RULE} inset-block`, RING_INSET],
])

/**
The one value a declaration may have, or `undefined` when it draws no part of the ring.
 */
const ringLengthOf = ({ owner, property, rule, value }: SheetDeclaration): string | undefined => {
  if (property === 'outline-offset') return RING_LENGTH
  if (property === RING_PROPERTY) return RING_WIDTH
  return (
    RING_GEOMETRY.get(`${owner} ${rule} ${property}`) ??
    (value.includes('--nave-border-width-focus') ? RING_WIDTH : undefined)
  )
}

/**
 * The ring lengths of a sheet that are not the one expression: every `outline-offset`, every
 * fallback of the ring's width, the band's and the bar's geometry.
 */
export const ringLengthProblems = (css: string): string[] =>
  declarationsOf(css)
    .filter((item) => (ringLengthOf(item) ?? item.value) !== item.value)
    .map((item) => said(item))

const isRowOf = (item: SheetDeclaration, row: RoomRow): boolean =>
  item.owner === `${PREFIX}${row.name}` && item.rule === row.rule && item.property === row.property

/**
 * What a sheet has wrong about the room for the ring: a row of the table whose declaration holds
 * another value, and a declaration outside the table that holds one of the four forms.
 */
export const roomProblems = (css: string): string[] =>
  declarationsOf(css).flatMap((item) => {
    const row = HOLDING_ROWS.find((candidate) => isRowOf(item, candidate))
    if (row !== undefined) return item.value === row.value ? [] : [said(item)]
    return Object.values(ROOM).some((form) => item.value.includes(form))
      ? [`${said(item)} is outside the table`]
      : []
  })

/**
 * The rows of the table a sheet has a declaration for.
 */
export const rowsIn = (css: string): RoomRow[] => {
  const items = declarationsOf(css)
  return HOLDING_ROWS.filter((row) => items.some((item) => isRowOf(item, row)))
}

interface AdmittedPx {
  readonly isAt: (item: SheetDeclaration) => boolean
  readonly reason: string
}

/**
 * The px lengths the stylesheet may hold, each matched whole in the property it belongs to.
 */
export const ADMITTED_PX: readonly AdmittedPx[] = [
  {
    isAt: ({ owner, property, value }) =>
      focusRingClasses.includes(owner) &&
      ((property === 'outline-offset' && value === RING_LENGTH) ||
        (property === 'outline-width' && value === RING_WIDTH)),
    reason: 'A focus ring is drawn in whole pixels and never under 2px.',
  },
  {
    isAt: ({ owner, property, rule, value }) =>
      owner === THUMB &&
      ((rule === THUMB_RULE && property === 'outline-offset' && value === RING_LENGTH) ||
        (rule === BAR_RULE && property === 'inset-inline' && value === RING_INSET) ||
        (rule === VERTICAL_BAR_RULE && property === 'inset-block' && value === RING_INSET)),
    reason: "The Slider thumb's ring, and the bar that covers the track under it.",
  },
  BAR_ADMISSION,
  {
    isAt: ({ owner, property, rule, value }) =>
      owner === BAND &&
      rule === BAND_RULE &&
      ((property === 'inset' && value === RING_INSET) ||
        (property === 'border-radius' && value === BAND_RADIUS)),
    reason: "The active option's band stands where a focus ring would.",
  },
  {
    isAt: ({ property, value }) => property === RING_PROPERTY && value === RING_WIDTH,
    reason: 'The width those two are measured from, when the token is missing.',
  },
  {
    isAt: (item) => HOLDING_ROWS.some((row) => isRowOf(item, row) && item.value === row.value),
    reason: 'The room a ring needs does not shrink with the text: the ring stops at 2px.',
  },
  {
    isAt: ({ owner, property, value }) =>
      owner === DIALOG &&
      ((property === 'padding' && value === DIALOG_INSET) ||
        (/^max-(?:inline|block)-size$/.test(property) &&
          value === `calc(100% - 2 * ${DIALOG_INSET})`)),
    reason: 'At a large root on a narrow window, the inset gives way to the content.',
  },
]

/**
 * The one at-rule outside the layer block: what makes a ring width of the wrong type fall back.
 */
export const RING_REGISTRATION = {
  inherits: 'false',
  'initial-value': '2px',
  syntax: '<length>',
}

export interface PropertyRule {
  readonly descriptors: Readonly<Record<string, string>>
  readonly isLast: boolean
  readonly isTopLevel: boolean
  readonly name: string
}

/**
 * Every `@property` rule of a sheet, with where it sits.
 */
export const propertyRules = (css: string): PropertyRule[] => {
  const root = postcss.parse(css)
  const found: PropertyRule[] = []
  root.walkAtRules('property', (rule) => {
    found.push({
      descriptors: Object.fromEntries(
        (rule.nodes ?? [])
          .filter((node) => node.type === 'decl')
          .map((node) => [node.prop, node.value.replaceAll(/["']/g, '')]),
      ),
      isLast: root.last === rule,
      isTopLevel: rule.parent?.type === 'root',
      name: rule.params,
    })
  })
  return found
}

const isRingRegistration = ({ descriptors, name }: PropertyRule): boolean =>
  name === RING_PROPERTY &&
  Object.keys(descriptors).length === 3 &&
  Object.entries(RING_REGISTRATION).every(([key, value]) => descriptors[key] === value)

/**
 * Every px of a sheet, its at-rules included, that no entry of `ADMITTED_PX` admits.
 */
export const pxProblems = (css: string): string[] => [
  ...declarationsOf(css)
    .filter(({ value }) => /[\d.]px\b/i.test(value))
    .filter((item) => ADMITTED_PX.every(({ isAt }) => !isAt(item)))
    .map((item) => said(item)),
  ...propertyRules(css)
    .filter((rule) => !isRingRegistration(rule))
    .map(({ name }) => `@property ${name}`),
]

/**
 * A rule's selector for the part it styles, whatever the orientation: the vertical bar is the same
 * `::before` the bar's own rule has already set the property on.
 */
const partOf = (rule: string): string => rule.replace('[data-orientation="vertical"]', '')

const placementProblems = (rules: ReturnType<typeof propertyRules>, isRead: boolean): string[] => {
  if (!isRead) return rules.map(({ name }) => `@property ${name} has no reader`)
  const isWellPlaced =
    rules.length === 1 &&
    rules.every((rule) => rule.isTopLevel && rule.isLast && isRingRegistration(rule))
  return isWellPlaced ? [] : ['the property is not registered once, after the layer block']
}

/**
 * What a sheet has wrong about the private property: the rule that registers it missing, repeated,
 * inside the layer block or before its end, and a part that reads it and does not set it.
 */
export const ringPropertyProblems = (css: string): string[] => {
  const items = declarationsOf(css)
  const readers = items.filter(({ value }) => value.includes(RING_READ))
  const setters = new Set(
    items
      .filter(({ property, value }) => property === RING_PROPERTY && value === RING_WIDTH)
      .map(({ owner, rule }) => `${owner} ${partOf(rule)}`),
  )
  const unset = readers
    .filter(({ owner, rule }) => !setters.has(`${owner} ${partOf(rule)}`))
    .map((item) => `${said(item)} reads a property its part does not set`)
  return [...placementProblems(propertyRules(css), readers.length > 0), ...unset]
}
