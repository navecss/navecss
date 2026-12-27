/**
 * Finding the colours a CSS value holds: a colour function with its arguments, a hex colour, a
 * named colour, `transparent` or `currentColor`.
 */

const FUNCTIONS =
  'color-mix|color|contrast-color|device-cmyk|hsla?|hwb|lab|lch|light-dark|oklab|oklch|rgba?'

const NAMES = `aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue
blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan
darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen
darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey
darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite
forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink
indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral
lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen
lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta
maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue
mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin
navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen
paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red
rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue
slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white
whitesmoke yellow yellowgreen transparent currentcolor`.split(/\s+/)

const COLOUR = new RegExp(
  String.raw`(?<![\w-])(?:(?:${FUNCTIONS})\([^()]*(?:\([^()]*\)[^()]*)*\)|(?:${NAMES.join('|')})(?![\w-]))|#[\da-f]{3,8}(?![\w-])`,
  'gi',
)

/**
 * The colours `value` holds, as written. Quoted strings are read past: a font may be named after a
 * colour.
 */
export function coloursIn(value: string): string[] {
  const unquoted = value.replaceAll(/"[^"]*"|'[^']*'/g, '""')
  return unquoted
    .matchAll(COLOUR)
    .map(([colour]) => colour)
    .toArray()
}

/**
 * Whether a colour is black with an alpha below 1, in the `rgb()` or `oklch()` spelling.
 */
export const isBlackWithAlpha = (colour: string): boolean =>
  /^(?:rgba?\(\s*0[\s,]+0[\s,]+0\s*[/,]|oklch\(\s*0%?\s+0\s+(?:0|none)\s*\/)\s*(?:0|0?\.\d+|\d{1,2}(?:\.\d+)?%)\s*\)$/i.test(
    colour,
  )
