/**
 * What each of Nave's colors is for, read from the record the tokens build writes: shared by the
 * guide for coding agents and by `ATOMS.md`.
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const PALETTE_RECORD_KEY = /^color\.(.+)\.(light|dark)$/

/**
 * Parses a `palette-record.json` document (`composePaletteRecord`'s own shape: `color.<slot>.
 * <branch>` entries, `$description` present only where `SLOT_DESCRIPTIONS` names the base slot)
 * into a `--nave-color-*` name → description map. **Throws, naming the slot, if a slot's light
 * and dark entries disagree on their description** — they are composed from the SAME
 * `SLOT_DESCRIPTIONS` lookup keyed on the base slot, so a disagreement is a defect in the record
 * this generator was handed, not a legitimate per-branch difference to render.
 */
export function derivePaletteDescriptions(record: Record<string, unknown>): Map<string, string> {
  const byBranch = new Map<string, { dark?: string; light?: string }>()
  for (const [key, value] of Object.entries(record)) {
    const match = PALETTE_RECORD_KEY.exec(key)
    if (!match) continue
    const slot = match[1]!
    const branch = match[2] as 'dark' | 'light'
    const description = (value as { $description?: string }).$description
    const bucket = byBranch.get(slot) ?? {}
    if (description !== undefined) bucket[branch] = description
    byBranch.set(slot, bucket)
  }

  const result = new Map<string, string>()
  for (const [slot, { light, dark }] of byBranch) {
    if (light !== dark) {
      throw new Error(
        `generate-skill: palette record slot "${slot}" disagrees between its light description ` +
          `(${JSON.stringify(light)}) and its dark description (${JSON.stringify(dark)})`,
      )
    }
    if (light !== undefined) result.set(`--nave-color-${slot.replaceAll('.', '-')}`, light)
  }
  return result
}

/**
 * Runs the real `@navecss/tokens` build once, into a temporary directory THIS function creates
 * and removes, and returns the parsed `palette-record.json` it wrote there. The seed is Nave's
 * own shipped primary tint (`shipped-seeds.ts`'s value, as a CSS colour string): every
 * `$description` in the record is seed-independent (keyed on the base slot, never the resolved
 * colour), so any accepted seed produces the same descriptions — this one is used only so the
 * build's other refusal paths see a real, in-range value.
 */
export async function buildPaletteRecord(): Promise<Record<string, unknown>> {
  const { build } = await import('@navecss/tokens/build')
  const outDir = mkdtempSync(path.join(tmpdir(), 'nave-skill-guide-'))
  try {
    await build({ seed: 'oklch(0.7859 0.1316 186.17)', outDir })
    const raw = readFileSync(path.join(outDir, 'palette-record.json'), 'utf8')
    return JSON.parse(raw) as Record<string, unknown>
  } finally {
    rmSync(outDir, { recursive: true, force: true })
  }
}
