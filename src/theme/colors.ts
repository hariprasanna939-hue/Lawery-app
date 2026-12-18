/**
 * AdvocateCaseHub Brand & Design System Colors
 * Built around the 6-color brand palette:
 * #17151C | #292531 | #45404F | #716879 | #AAA2B3 | #E2DDE7
 */

export const brandPalette = {
  ink: '#17151C',
  plumDark: '#292531',
  plumSlate: '#45404F',
  mauve: '#716879',
  lavenderMuted: '#AAA2B3',
  lavenderSoft: '#E2DDE7',
} as const;

export const colors = {
  // Brand Palette
  ink: brandPalette.ink,
  primaryDark: brandPalette.plumDark,
  primary: brandPalette.plumSlate,
  primaryForeground: '#FFFFFF',
  primaryMuted: brandPalette.mauve,
  primaryLight: brandPalette.lavenderSoft,
  secondary: brandPalette.mauve,
  muted: brandPalette.lavenderMuted,
  lavenderMuted: brandPalette.lavenderMuted,
  lavenderSoft: brandPalette.lavenderSoft,

  // Light-First Canvas & Surfaces
  background: '#F7F5FA', // Soft lavender-white canvas
  card: '#FFFFFF', // Crisp elevated white card
  surface: '#FFFFFF',
  cardForeground: brandPalette.ink,
  surfaceSecondary: '#EFEBF4',
  surfaceTinted: brandPalette.lavenderSoft,

  // Utility
  white: '#FFFFFF',
  danger: '#DC2626',

  // Typography
  textPrimary: brandPalette.ink, // #17151C
  textSecondary: brandPalette.mauve, // #716879
  textTertiary: brandPalette.lavenderMuted, // #AAA2B3
  textInverse: '#FFFFFF',

  // Borders & Dividers
  border: '#E5DFEC',
  borderStrong: brandPalette.lavenderMuted,
  inputBorder: '#D8D1E0',
  inputBackground: '#FAF8FC',
  divider: '#ECE7F2',

  // Functional Semantic Accents
  success: '#16A34A',
  successLight: '#ECFDF5',
  successBorder: '#BBF7D0',
  successForeground: '#15803D',

  warning: '#D97706',
  warningLight: '#FFFBEB',
  warningBorder: '#FDE68A',
  warningForeground: '#B45309',

  destructive: '#DC2626',
  destructiveLight: '#FEF2F2',
  destructiveBorder: '#FECACA',
  destructiveForeground: '#B91C1C',

  info: brandPalette.plumSlate,
  infoLight: brandPalette.lavenderSoft,
  infoBorder: brandPalette.lavenderMuted,
  infoForeground: brandPalette.plumDark,

  // Status Badge pairs
  status: {
    listed: {
      bg: '#ECFDF5',
      text: '#15803D',
      border: '#BBF7D0',
    },
    active: {
      bg: '#ECFDF5',
      text: '#15803D',
      border: '#BBF7D0',
    },
    lead: {
      bg: '#FFFBEB',
      text: '#B45309',
      border: '#FDE68A',
    },
    benchChanged: {
      bg: '#FEF2F2',
      text: '#B91C1C',
      border: '#FECACA',
    },
    disposed: {
      bg: '#EFEBF4',
      text: '#45404F',
      border: '#D8D1E0',
    },
    inactive: {
      bg: '#F4F1F8',
      text: '#716879',
      border: '#E2DDE7',
    },
  },
} as const;

export type ColorName = keyof typeof colors;
