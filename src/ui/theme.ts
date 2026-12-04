/** The only colours the presentation uses, plus neutral greys. */
export const C = {
  white: '#FFFFFF',
  yellow: '#FFC83D',
  blue: '#1769AA',
  black: '#080808',
  // neutrals derived for text, rules and technical surfaces
  g900: '#101216',
  g800: '#1a1d23',
  g700: '#272b33',
  g600: '#3a3f49',
  g500: '#5c6270',
  g400: '#878d99',
  g300: '#b4b9c2',
  g200: '#d8dbe0',
  g100: '#eef0f3',
} as const

/** Semantics: yellow is perception, blue is control. */
export const PERCEPTION = C.yellow
export const CONTROL_C = C.blue
