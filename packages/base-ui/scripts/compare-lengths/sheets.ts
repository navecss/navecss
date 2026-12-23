/**
 * Reading the sheets two builds ship, and pairing their declarations.
 */
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import postcss, { type AnyNode, type Declaration } from 'postcss'

export interface Entry {
  readonly important: boolean
  readonly prop: string
  /**
  The private custom properties the declaration's own rule sets, which its value may read.
   */
  readonly privates: readonly (readonly [string, string])[]
  readonly value: string
}

interface Sheet {
  readonly declarations: ReadonlyMap<string, Entry>
  readonly properties: readonly string[]
}

const oneLine = (text: string): string =>
  text.replaceAll(/\s+/g, ' ').replaceAll('( ', '(').replaceAll(' )', ')').trim()

/**
The at-rules and selectors a node sits in, outermost first.
 */
const chainOf = (node: AnyNode): string => {
  const chain: string[] = []
  for (let at = node.parent; at && at.type !== 'root'; at = at.parent!) {
    const holder = at as AnyNode
    if (holder.type === 'atrule') chain.unshift(`@${holder.name} ${oneLine(holder.params)}`)
    else if (holder.type === 'rule') chain.unshift(oneLine(holder.selector))
  }
  return chain.join(' > ')
}

const isPrivate = (node: AnyNode): node is Declaration =>
  node.type === 'decl' && node.prop.startsWith('--_')

/**
 * A sheet's declarations by where they are: at-rules, selectors, property, and which one of them
 * when a rule declares a property more than once.
 */
const readSheet = (css: string): Sheet => {
  const declarations = new Map<string, Entry>()
  const properties: string[] = []
  const root = postcss.parse(css)
  root.walkAtRules('property', ({ params }) => {
    properties.push(params)
  })
  root.walkDecls((node) => {
    const parent = node.parent as AnyNode | undefined
    if (parent?.type === 'atrule' && parent.name === 'property') return
    const place = `${chainOf(node)} | ${node.prop}`
    let index = 0
    while (declarations.has(`${place} #${String(index)}`)) index += 1
    declarations.set(`${place} #${String(index)}`, {
      important: node.important === true,
      privates: ((node.parent?.nodes ?? []) as AnyNode[])
        .filter((sibling) => isPrivate(sibling))
        .map(({ prop, value }) => [prop, value] as const),
      prop: node.prop,
      value: oneLine(node.value),
    })
  })
  return { declarations, properties }
}

interface RegistryItem {
  readonly files?: readonly { readonly content?: string; readonly path: string }[]
}

const read = (root: string, file: string): string =>
  readFileSync(path.join(root, 'packages', file), 'utf8')

/**
 * The text of every sheet a checkout built: the stylesheet, core's atoms and reset, and the CSS
 * Module of each registry item.
 */
export const sheetsOf = (root: string): Map<string, string> => {
  const sheets = new Map([
    ['base-ui styles.css', read(root, 'base-ui/dist/styles.css')],
    ['core atomic.css', read(root, 'core/dist/atomic.css')],
    ['core reset.css', read(root, 'core/dist/reset.css')],
  ])
  const items = readdirSync(path.join(root, 'packages/base-ui/dist/registry'))
  for (const file of items) {
    const item = JSON.parse(read(root, `base-ui/dist/registry/${file}`)) as RegistryItem
    const files = item.files ?? []
    for (const { content, path: at } of files) {
      if (content && at.endsWith('.css')) sheets.set(`registry ${path.basename(at)}`, content)
    }
  }
  return sheets
}

export const tokensOf = (root: string): string => read(root, 'tokens/dist/tokens.css')

export interface Pair {
  readonly after: Entry
  readonly at: string
  readonly before: Entry
}

export interface Pairing {
  /**
  The declarations of the older build, found again or not.
   */
  readonly declared: number
  readonly pairs: readonly Pair[]
  readonly unpaired: readonly string[]
  readonly unpairedProperties: readonly string[]
}

export const pairSheets = (
  before: ReadonlyMap<string, string>,
  after: ReadonlyMap<string, string>,
): Pairing => {
  const pairs: Pair[] = []
  const unpaired: string[] = []
  const unpairedProperties: string[] = []
  let declared = 0
  const names = new Set([...after.keys(), ...before.keys()])
  for (const name of names) {
    const old = readSheet(before.get(name) ?? '')
    const now = readSheet(after.get(name) ?? '')
    declared += old.declarations.size
    for (const [place, entry] of old.declarations) {
      const match = now.declarations.get(place)
      if (match) pairs.push({ after: match, at: `${name}: ${place}`, before: entry })
      else unpaired.push(`only before, ${name}: ${place}`)
    }
    for (const place of now.declarations.keys()) {
      if (!old.declarations.has(place)) unpaired.push(`only after, ${name}: ${place}`)
    }
    unpairedProperties.push(
      ...old.properties
        .filter((property) => !now.properties.includes(property))
        .map((property) => `only before, ${name}: @property ${property}`),
      ...now.properties
        .filter((property) => !old.properties.includes(property))
        .map((property) => `only after, ${name}: @property ${property}`),
    )
  }
  return { declared, pairs, unpaired, unpairedProperties }
}
