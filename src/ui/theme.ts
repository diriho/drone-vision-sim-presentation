/** Coastal palette: sea glass, open water, warm stone and deep slate. */
export const C = {
  white: '#FFFFFF',
  yellow: '#E8C45B',
  blue: '#7FA7C4',
  black: '#3B2A22',
  slate: '#2F4558',
  /**
   * The yellow, darkened until it holds 5.4:1 on sea glass. Perception text and
   * perception rules use this; the yellow itself is for fills and marks, where
   * contrast is carried by what sits behind it.
   */
  amber: '#7A5E24',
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

/**
 * The scene's own darks, mixed down from the slate so every shadowed surface
 * sits on one hue. Shells, lenses and plenums read as cool slate rather than
 * as five unrelated greys.
 */
export const D = {
  d900: '#0B1319',
  d800: '#111A21',
  d700: '#1A2630',
  d600: '#273442',
  d500: '#36495B',
  d400: '#4A5E70',
} as const

/** Semantics: yellow is perception, blue is control. */
export const PERCEPTION = C.yellow
