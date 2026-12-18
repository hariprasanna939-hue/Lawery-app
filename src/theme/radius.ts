/**
 * Corner radius tokens for cards, inputs, pills, and bottom sheets.
 */

export const radii = {
  none: 0,
  xs: 6,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 22,
  xxl: 28,
  full: 9999,
} as const;

export type Radius = keyof typeof radii;
