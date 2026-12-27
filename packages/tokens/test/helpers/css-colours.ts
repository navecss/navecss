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

// A colour function is matched up to its opening bracket; `endOfArguments` finds where it closes.
const COLOUR = new RegExp(
  String.raw`(?<![\w-])(?:(?:${FUNCTIONS})\(|(?:${NAMES.join('|')})(?![\w-]))|#[\da-f]{3,8}(?![\w-])`,
  'gi',
)

/**
 * Where the arguments that start at `from` end, just past the closing bracket, however deeply
 * brackets nest inside them. Unclosed arguments run to the end of the value.
 */
function endOfArguments(value: string, from: number): number {
  let depth = 1
  for (let at = from; at < value.length; at += 1) {
    if (value[at] === '(') depth += 1
    if (value[at] === ')') depth -= 1
    if (depth === 0) return at + 1
  }
  return value.length
}

/**
 * The colours `value` holds, as written. Quoted strings are read past: a font may be named after a
 * colour.
 */
export function coloursIn(value: string): string[] {
  const unquoted = value.replaceAll(/"[^"]*"|'[^']*'/g, '""')
  const colours: string[] = []
  let end = 0
  for (const { 0: found, index } of unquoted.matchAll(COLOUR)) {
    // What a function holds is part of that function's colour, not a colour of its own.
    if (index < end) continue
    end = index + found.length
    if (found.endsWith('(')) end = endOfArguments(unquoted, end)
    colours.push(unquoted.slice(index, end))
  }
  return colours
}

/**
 * Whether a colour is black with an alpha below 1, in the `rgb()` or `oklch()` spelling.
 */
export const isBlackWithAlpha = (colour: string): boolean =>
  /^(?:rgba?\(\s*0[\s,]+0[\s,]+0\s*[/,]|oklch\(\s*0%?\s+0\s+(?:0|none)\s*\/)\s*(?:0|0?\.\d+|\d{1,2}(?:\.\d+)?%)\s*\)$/i.test(
    colour,
  )
