/**
 * An element photographed as the engine painted it, read one device pixel at a time.
 */
import { page } from 'vitest/browser'

export type Colour = readonly [red: number, green: number, blue: number]

export interface Photo {
  readonly colourAt: (x: number, y: number) => Colour
  readonly height: number
  readonly width: number
}

export const photograph = async (element: HTMLElement): Promise<Photo> => {
  const base64 = await page.screenshot({ element, save: false })
  const response = await fetch(`data:image/png;base64,${base64}`)
  const bitmap = await createImageBitmap(await response.blob())
  const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')
  if (context === null) throw new Error('no 2d canvas to read the photograph with')
  context.drawImage(bitmap, 0, 0)
  const { data, height, width } = context.getImageData(0, 0, bitmap.width, bitmap.height)
  return {
    colourAt: (x, y) => {
      const offset = (y * width + x) * 4
      return [data[offset]!, data[offset + 1]!, data[offset + 2]!]
    },
    height,
    width,
  }
}

/**
How far apart two colours are: the difference in each channel, summed.
 */
export const distance = (one: Colour, other: Colour): number =>
  one.reduce((sum, channel, index) => sum + Math.abs(channel - other[index]!), 0)
