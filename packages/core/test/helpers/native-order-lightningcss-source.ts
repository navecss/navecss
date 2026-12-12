/**
 * The stylesheet the Lightning CSS previous-targets fixture builds: a declaration, an atom pair, a
 * declaration between two directives, and a nested rule after a directive, one shape per class.
 */
export const NATIVE_ORDER_LIGHTNING_SOURCE = `.c1 { @nave hideDesktopUp; display: grid }
.c2 { @nave hideDesktopUp flex; }
.d3 { @nave hideDesktopUp; color: red; @nave flex; }
.f3 { @nave focusRing; &:focus { outline: none } }
`
