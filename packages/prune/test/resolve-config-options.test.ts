/**
 * The config options that steer an import in TypeScript and not in Next.js: `customConditions` and
 * `moduleSuffixes`. Next.js 16.5.1 bundles the same file with either set as without it, on Turbopack
 * and on webpack, so the plugin resolves to that file too.
 */
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { createResolver } from '../src/resolve.ts'
import { runAndRead, scratchProjects } from './helpers/graph-fixture.ts'

const make = scratchProjects()

const CX = "import { cx } from '@navecss/core/cx'"
const PAGE = 'export default function Page() {\n  return <Box />\n}\n'

function configWith(compilerOptions: object): string {
  return JSON.stringify({ compilerOptions: { paths: { '@/*': ['./*'] }, ...compilerOptions } })
}

function filesOf(project: ReturnType<typeof make>, specifier: string): string[] {
  const resolver = createResolver(project.dir, ['production'])
  const { files } = resolver.resolve(path.join(project.dir, 'app/page.tsx'), specifier, false)
  return files.map((file) => path.relative(project.dir, file))
}

/**
 * A package whose `exports` give one file under the `my-source` condition and another otherwise.
 */
function installConditional(project: ReturnType<typeof make>): void {
  project.install('kit', {
    'package.json': JSON.stringify({
      name: 'kit',
      version: '1.0.0',
      type: 'module',
      dependencies: { '@navecss/core': '*' },
      exports: {
        '.': { 'my-source': './source.js', default: './built.js' },
        './sheet.css': { 'my-source': './source.css', default: './built.css' },
      },
    }),
    'source.js': `${CX}\nexport const Box = () => cx('flex')\n`,
    'built.js': `${CX}\nexport const Box = () => cx('grid')\n`,
    'source.css': '.source { color: red }\n',
    'built.css': '.built { color: red }\n',
  })
}

describe('AC-nextjs-used-atoms-04: customConditions, which Next.js does not read', () => {
  it('AC-nextjs-used-atoms-04: a package resolves to the file its default condition gives', () => {
    const project = make({ 'tsconfig.json': configWith({ customConditions: ['my-source'] }) })
    installConditional(project)
    expect(filesOf(project, 'kit')).toEqual(['node_modules/kit/built.js'])
  })

  it('AC-nextjs-used-atoms-04: the layer keeps the atoms of the file Next.js bundles', async () => {
    const project = make({
      'tsconfig.json': configWith({ customConditions: ['my-source'] }),
      'app/page.tsx': `import { Box } from 'kit'\n\n${PAGE}`,
    })
    installConditional(project)
    const { atoms } = await runAndRead(project)
    expect(atoms).toEqual(['grid'])
  })

  it('AC-nextjs-used-atoms-04: an inherited customConditions is not read either', () => {
    const project = make({
      'tsconfig.json': JSON.stringify({ extends: './base.json' }),
      'base.json': configWith({ customConditions: ['my-source'] }),
    })
    installConditional(project)
    expect(filesOf(project, 'kit')).toEqual(['node_modules/kit/built.js'])
  })

  it('AC-nextjs-used-atoms-04: an @import of a package reaches the stylesheet its default condition gives', async () => {
    const project = make({
      'tsconfig.json': configWith({ customConditions: ['my-source'] }),
      'app/page.tsx': `import './page.css'\n\n${PAGE.replace('<Box />', 'null')}`,
      'app/page.css': "@import 'kit/sheet.css';\n",
    })
    installConditional(project)
    const { record } = await runAndRead(project)
    expect(Object.keys(record.files)).toContain('node_modules/kit/built.css')
    expect(Object.keys(record.files)).not.toContain('node_modules/kit/source.css')
  })
})

describe('AC-nextjs-used-atoms-04: moduleSuffixes, which Next.js does not read', () => {
  const FILES = {
    'tsconfig.json': configWith({ moduleSuffixes: ['.ios', ''] }),
    'ui/Card.ios.tsx': '',
    'ui/Card.tsx': '',
  }

  it.each(['../ui/Card', '@/ui/Card'])(
    'AC-nextjs-used-atoms-04: %s resolves to the file with no suffix',
    (specifier) => {
      expect(filesOf(make(FILES), specifier)).toEqual(['ui/Card.tsx'])
    },
  )

  it('AC-nextjs-used-atoms-04: a file is found when the list leaves out the empty suffix', () => {
    const project = make({
      'tsconfig.json': configWith({ moduleSuffixes: ['.ios'] }),
      'ui/Card.tsx': '',
    })
    expect(filesOf(project, '@/ui/Card')).toEqual(['ui/Card.tsx'])
  })
})
