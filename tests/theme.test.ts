import { colors, spacing, typography, radii } from '@/theme';

describe('Theme System', () => {
  it('defines the correct brand colors matching web application', () => {
    expect(colors.primary).toBe('#132238');
    expect(colors.background).toBe('#F6F8FA');
    expect(colors.card).toBe('#FFFFFF');
    expect(colors.success).toBe('#10B981');
    expect(colors.warning).toBe('#F59E0B');
    expect(colors.destructive).toBe('#EF4444');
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
    expect(radii.lg).toBe(12);
    expect(radii.full).toBe(9999);
  });
});
