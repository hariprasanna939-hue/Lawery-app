import { colors, brandPalette, spacing, typography, radii } from '@/theme';

describe('Theme System', () => {
  it('defines the exact 6-color brand palette and light-first canvas', () => {
    expect(brandPalette.ink).toBe('#17151C');
    expect(brandPalette.plumDark).toBe('#292531');
    expect(brandPalette.plumSlate).toBe('#45404F');
    expect(brandPalette.mauve).toBe('#716879');
    expect(brandPalette.lavenderMuted).toBe('#AAA2B3');
    expect(brandPalette.lavenderSoft).toBe('#E2DDE7');

    expect(colors.textPrimary).toBe('#17151C');
    expect(colors.primaryDark).toBe('#292531');
    expect(colors.primary).toBe('#45404F');
    expect(colors.textSecondary).toBe('#716879');
    expect(colors.lavenderMuted).toBe('#AAA2B3');
    expect(colors.lavenderSoft).toBe('#E2DDE7');
    expect(colors.background).toBe('#F7F5FA');
    expect(colors.card).toBe('#FFFFFF');
  });

  it('provides comprehensive spacing values', () => {
    expect(spacing.xs).toBe(4);
    expect(spacing.sm).toBe(8);
    expect(spacing.md).toBe(12);
    expect(spacing.base).toBe(16);
    expect(spacing.xl).toBe(24);
  });

  it('defines typography scales and border radii', () => {
    expect(typography.sizes.body).toBe(14);
    expect(typography.sizes.heading).toBe(24);
    expect(radii.lg).toBe(18);
    expect(radii.full).toBe(9999);
  });
});
