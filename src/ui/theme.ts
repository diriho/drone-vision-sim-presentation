/** Coastal palette: sea glass, open water, warm stone and deep slate. */
export const C = {
  white: '#FFFFFF',
  yellow: '#E8C45B',
  blue: '#7FA7C4',
  black: '#3B2A22',
  slate: '#2F4558',
  // A quiet sea-glass ramp keeps body copy and technical detail legible.
  g900: '#2F4558',
  g800: '#3B2A22',
  g700: '#43596B',
  g600: '#586E7F',
  g500: '#718695',
  g400: '#91A2AD',
  g300: '#B9C8CE',
  g200: '#D5DFE2',
  g100: '#EEF2F3',
} as const

/** Semantics: yellow is perception, blue is control. */
export const PERCEPTION = C.yellow
export const CONTROL_C = C.blue
