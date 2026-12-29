/**
Reading a selector list as text. Nothing here imports from Node, so the browser suites use it too.
 */

/**
 * Splits a selector list at its top-level commas, so `&:disabled, &[aria-disabled="true"]` is two
 * selectors and `:not(:disabled, [x])` is one.
 */
export const splitSelectorList = (list: string): string[] => {
  const parts: string[] = []
  let depth = 0
  let start = 0
  for (let index = 0; index < list.length; index += 1) {
    const char = list[index]
    if (char === '(' || char === '[') depth += 1
    else if (char === ')' || char === ']') depth -= 1
    else if (char === ',' && depth === 0) {
      parts.push(list.slice(start, index).trim())
      start = index + 1
    }
  }
  parts.push(list.slice(start).trim())
  return parts
}

/**
 * Whether every selector of a list ends in a `::before` or an `::after`, so that the rule reaches
 * generated boxes alone. They hold no element that a clip could cut off.
 */
export const isForGeneratedBoxes = (list: string): boolean =>
  splitSelectorList(list).every((selector) => /::(?:before|after)$/.test(selector))
