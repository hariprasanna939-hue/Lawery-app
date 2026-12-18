/**
 * Typography tokens for scale, weight, and line heights.
 */
export { radii } from './radius';
export { shadows } from './shadows';

export const typography = {
  fontRegular: undefined,
  fontMedium: undefined,
  fontSemiBold: undefined,
  fontBold: undefined,
  sizes: {
    micro: 10,
    caption: 12,
    bodySm: 13,
    body: 14,
    bodyLg: 16,
    subheading: 18,
    headingSm: 20,
    heading: 24,
    display: 28,
    metric: 34,
  },
  weights: {
    regular: '400' as const,
    medium: '500' as const,
    semibold: '600' as const,
    bold: '700' as const,
    heavy: '800' as const,
  },
  lineHeights: {
    tight: 1.2,
    normal: 1.4,
    relaxed: 1.6,
  },
} as const;
