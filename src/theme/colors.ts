/**
 * AdvocateCaseHub Theme Colors
 * Faithfully extracted from the web application CSS variables and Tailwind configuration.
 */

export const colors = {
  // Brand & Dominant institutional colors
  primary: '#132238', // Deep Navy
  primaryForeground: '#FFFFFF',
  primaryMuted: '#1E3659',
  primaryLight: '#E8EDF5',

  // Canvas & Surfaces
  background: '#F6F8FA', // Slate white page background
  card: '#FFFFFF', // Clean white card surface
  surface: '#FFFFFF', // Surface alias
  cardForeground: '#192534',
  surfaceSecondary: '#EEF2F6',

  // Utility colors
  white: '#FFFFFF',
  danger: '#EF4444',

  // Text colors
  textPrimary: '#192534', // Foreground
  textSecondary: '#64748B', // Muted foreground
  textTertiary: '#94A3B8', // Placeholder / disabled
  textInverse: '#FFFFFF',

  // Borders & Dividers
  border: '#E2E8F0',
  inputBorder: '#E2E8F0',
  inputBackground: '#F8FAFC',
  divider: '#EDF2F7',

  // Functional Semantic Accents
  success: '#10B981', // Emerald
  successLight: '#ECFDF5',
  successBorder: '#A7F3D0',
  successForeground: '#047857',

  // Warnings & Leads
  warning: '#F59E0B', // Amber
  warningLight: '#FFFBEB',
  warningBorder: '#FDE68A',
  warningForeground: '#B45309',

  // Destructive / Urgent Alerts
  destructive: '#EF4444', // Red
  destructiveLight: '#FEF2F2',
  destructiveBorder: '#FECACA',
  destructiveForeground: '#B91C1C',

  // Info / Notice
  info: '#3B82F6', // Blue
  infoLight: '#EFF6FF',
  infoBorder: '#BFDBFE',
  infoForeground: '#1D4ED8',

  // Status Badge specific color pairs
  status: {
    listed: {
      bg: '#ECFDF5',
      text: '#047857',
      border: '#A7F3D0',
    },
    active: {
      bg: '#ECFDF5',
      text: '#047857',
      border: '#A7F3D0',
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
      bg: '#F1F5F9',
      text: '#475569',
      border: '#E2E8F0',
    },
    inactive: {
      bg: '#F1F5F9',
      text: '#64748B',
      border: '#E2E8F0',
    },
  },
} as const;

export type ColorName = keyof typeof colors;
