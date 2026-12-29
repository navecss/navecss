import { queryAllByRole } from '@testing-library/dom'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { type ComponentType, createElement, type ReactElement } from 'react'
import { afterEach, describe, expect, it } from 'vitest'

import { cleanup, render } from '../support/react.ts'
import { fencesOf, readReadme } from '../support/readme.ts'
import { PACKAGE_DIR } from '../support/stylesheet.ts'
import { LATER_SUBPATH_NAMES } from '../support/subpaths.ts'
import { laterParts, tableP } from '../support/table-p.ts'
import { runMinor } from '../support/w6-minors.ts'

afterEach(cleanup)

// One directory per run: the runs are separate workers and write the same examples at once.
const DIRECTORY = path.join(
  PACKAGE_DIR,
  'test/fixtures/readme-examples',
  // eslint-disable-next-line turbo/no-undeclared-env-vars -- a test-run variable set by vitest.config.ts, not a build input
  `${process.env.NAVE_BASE_UI}-react-${process.env.NAVE_REACT}`,
)

/**
Whether the run's Base UI has every component the example imports: the floor lacks the later ones.
 */
const isRenderable = (body: string): boolean =>
  runMinor().version !== '1.3.0' ||
  LATER_SUBPATH_NAMES.every((subpath) => !body.includes(`'@navecss/base-ui/${subpath}'`))

const components = fencesOf(readReadme()).filter(
  ({ body, language }) => language === 'tsx' && isRenderable(body),
)

/**
 * The example as the README writes it, with the package's own import specifiers pointed at its
 * source: the render runs alias React and Base UI for Vite-transformed code only, and the sources
 * are the modules the built package is made of.
 */
const toSource = (body: string): string =>
  body.replaceAll(/'@navecss\/base-ui\/([\w-]+)'/g, "'../../../../src/$1/index.ts'")

const load = async (name: string, body: string): Promise<ComponentType> => {
  mkdirSync(DIRECTORY, { recursive: true })
  const file = path.join(DIRECTORY, `${name}.tsx`)
  writeFileSync(file, toSource(body))
  const module = (await import(/* @vite-ignore */ file)) as { default: ComponentType }
  return module.default
}

const classesByTag: ReadonlyMap<string, readonly string[]> = new Map([...tableP, ...laterParts])

const PART_TAG = /<([A-Z]\w*(?:\.[A-Z]\w*)?)[\s/>]/g

/**
Every styled part the example writes as a tag, with the classes its row names.
 */
const styledTags = (body: string): [string, readonly string[]][] =>
  [...new Set(body.matchAll(PART_TAG).map((match) => match[1] ?? ''))]
    .filter((tag) => classesByTag.has(tag))
    .map((tag) => [tag, classesByTag.get(tag) ?? []])

const missingClasses = (body: string, root: ParentNode): string[] =>
  styledTags(body).flatMap(([tag, classes]) =>
    classes
      .filter((name) => root.querySelector(`.${name}`) === null)
      .map((name) => `${tag} -> ${name}`),
  )

/**
The roles of the controls a person presses, fills in or chooses from.
 */
const CONTROL_ROLES = [
  'button',
  'checkbox',
  'combobox',
  'link',
  'listbox',
  'menuitem',
  'menuitemcheckbox',
  'menuitemradio',
  'option',
  'radio',
  'searchbox',
  'slider',
  'spinbutton',
  'switch',
  'tab',
  'textbox',
]

/**
The password inputs of the page that have no accessible name. A password input has no ARIA role, so
each is a text input for the time of the query, to be named the way every other control is. A
placeholder on its own is not counted as a name here.
 */
const unnamedPasswords = (): string[] => {
  const inputs = [...document.body.querySelectorAll<HTMLInputElement>('input[type="password"]')]
  try {
    for (const input of inputs) input.type = 'text'
    const named = new Set(queryAllByRole(document.body, 'textbox', { name: /\S/ }))
    return inputs.filter((input) => !named.has(input)).map(() => 'password')
  } finally {
    for (const input of inputs) input.type = 'password'
  }
}

/**
The controls of the page that have no accessible name: each password input, then the others by role.
 */
const unnamedControls = (): string[] => [
  ...unnamedPasswords(),
  ...CONTROL_ROLES.flatMap((role) => {
    const named = new Set(queryAllByRole(document.body, role, { name: /\S/ }))
    return queryAllByRole(document.body, role)
      .filter((control) => !named.has(control))
      .map(() => role)
  }),
]

/**
A Menubar with one menu whose trigger takes the props written.
 */
const plantedMenubar = (props: string): string =>
  [
    "import { Menu } from '@navecss/base-ui/menu'",
    "import { Menubar } from '@navecss/base-ui/menubar'",
    'export default function Planted() {',
    '  return (',
    '    <Menubar>',
    '      <Menu.Root>',
    `        <Menu.Trigger${props}>File</Menu.Trigger>`,
    '      </Menu.Root>',
    '    </Menubar>',
    '  )',
    '}',
  ].join('\n')

describe('AC-base-ui-overlay-completion-42: the README examples render, and each styled part has its class (extends AC-base-ui-bridge-48)', () => {
  it('has TSX examples', () => {
    expect(components.length).toBeGreaterThan(0)
  })

  it.each(components.map(({ body }, index) => ({ body, index })))(
    'renders example $index without error, every part it writes that renders carrying its class',
    async ({ body, index }) => {
      const Example = await load(`example-${index}`, body)
      await render(createElement(Example))
      const rendered = styledTags(body).filter(([, classes]) =>
        classes.some((name) => document.body.querySelector(`.${name}`) !== null),
      )
      expect(rendered.length).toBeGreaterThan(0)
      // A part a closed popup holds is not mounted, so a part counts once something of its row is.
      const unmatched = rendered.flatMap(([tag, classes]) =>
        classes
          .filter((name) => document.body.querySelector(`.${name}`) === null)
          .map((name) => `${tag} -> ${name}`),
      )
      expect(unmatched).toEqual([])
    },
  )

  it.each(components.map(({ body }, index) => ({ body, index })))(
    'gives every control of example $index an accessible name',
    async ({ body, index }) => {
      const Example = await load(`example-${index}`, body)
      await render(createElement(Example))

      expect(unnamedControls()).toEqual([])
    },
  )

  it('control: a field, a password input, a menu item or a button with no accessible name is reported', async () => {
    await render(
      createElement(
        'div',
        {},
        createElement('input'),
        createElement('input', { type: 'password' }),
        createElement('div', { role: 'menuitem' }),
        createElement('button'),
      ),
    )

    expect(unnamedControls()).toEqual(['password', 'button', 'menuitem', 'textbox'])
  })

  it('control: a password input with an empty or missing name is reported, a named one is not', async () => {
    const password = (props: Record<string, string>): ReactElement =>
      createElement('input', { type: 'password', ...props })
    await render(
      createElement(
        'div',
        {},
        password({ 'aria-label': '' }),
        password({ 'aria-labelledby': 'nowhere' }),
        createElement('label', { htmlFor: 'empty-label' }),
        password({ id: 'empty-label' }),
        password({ 'aria-label': 'Password' }),
      ),
    )

    expect(unnamedControls()).toEqual(['password', 'password', 'password'])
  })

  it.each([
    { how: 'a title', isNamed: true, markup: '<input type="password" title="Password">' },
    {
      how: 'a placeholder alone',
      isNamed: false,
      markup: '<input type="password" placeholder="Password">',
    },
    {
      how: 'a label beside a missing aria-labelledby',
      isNamed: true,
      markup:
        '<label for="p">Password</label><input id="p" type="password" aria-labelledby="nowhere">',
    },
    {
      how: 'a label holding an image with alt text',
      isNamed: true,
      markup: '<label for="p"><img alt="Password"></label><input id="p" type="password">',
    },
    {
      how: 'a label whose text is aria-hidden',
      isNamed: false,
      markup:
        '<label for="p"><span aria-hidden="true">Password</span></label><input id="p" type="password">',
    },
    {
      how: 'a label whose text is not displayed',
      isNamed: false,
      markup:
        '<label for="p"><span style="display: none">Password</span></label><input id="p" type="password">',
    },
  ])(
    'control: a password input is named as any other control is: $how',
    async ({ isNamed, markup }) => {
      await render(createElement('div', { dangerouslySetInnerHTML: { __html: markup } }))

      expect(unnamedControls()).toEqual(isNamed ? [] : ['password'])
      expect(document.body.querySelector('input')?.type).toBe('password')
    },
  )

  it('control: a part rendered without the wrapper is reported', async () => {
    const body =
      "import { Button } from '@base-ui/react/button'\nexport default function Bare() {\n  return <Button>Save</Button>\n}"
    const Example = await load('planted', body)
    await render(createElement(Example))
    expect(missingClasses(body, document.body)).toEqual(['Button -> nave-base-ui-button'])
  })

  it('control: a Menubar trigger renders a ghost Button with the variant and a plain one without', async () => {
    const ghosts = async (name: string, props: string): Promise<number> => {
      const Example = await load(name, plantedMenubar(props))
      await render(createElement(Example))
      expect(document.body.querySelectorAll('.nave-base-ui-button')).toHaveLength(1)
      return document.body.querySelectorAll('.nave-base-ui-button[data-nave-variant="ghost"]')
        .length
    }
    expect(await ghosts('planted-menubar-plain', '')).toBe(0)
    expect(await ghosts('planted-menubar-ghost', ' variant="ghost"')).toBe(1)
  })

  it('renders the Menubar example with every trigger a ghost Button', async () => {
    const menubars = components.filter(({ body }) => /<Menubar[\s>]/.test(body))
    expect(menubars.length).toBeGreaterThan(0)
    for (const [index, { body }] of menubars.entries()) {
      const Example = await load(`menubar-${index}`, body)
      await render(createElement(Example))
      const written = body.matchAll(/<Menu\.Trigger\b/g).toArray().length
      const ghosts = document.body.querySelectorAll(
        '.nave-base-ui-button[data-nave-variant="ghost"]',
      )
      expect(written).toBeGreaterThan(0)
      expect(ghosts).toHaveLength(written)
      expect(document.body.querySelectorAll('.nave-base-ui-toolbar')).toHaveLength(1)
    }
  })

  it('renders the Combobox example with its InputGroup carrying the input group class around the input', async () => {
    const comboboxes = components.filter(({ body }) => /<Combobox\.Root[\s>]/.test(body))
    expect(comboboxes).toHaveLength(1)
    const Example = await load('combobox', comboboxes[0]?.body ?? '')
    await render(createElement(Example))
    const group = document.body.querySelector('.nave-base-ui-input-group')
    expect(group).not.toBeNull()
    expect(group?.querySelector('input.nave-base-ui-number-field-input')).not.toBeNull()
    expect(document.body.querySelectorAll('.nave-base-ui-number-field-input')).toHaveLength(1)
  })
  it('leaves out of a run only the examples whose component its Base UI lacks', () => {
    const written = fencesOf(readReadme()).filter(({ language }) => language === 'tsx')
    expect(written.length - components.length).toBe(runMinor().version === '1.3.0' ? 2 : 0)
  })
})
