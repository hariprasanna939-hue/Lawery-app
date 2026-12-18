import React from 'react';
import { View, Text, StyleSheet, ViewProps, TouchableOpacity } from 'react-native';
import { colors, spacing, typography, radii, shadows } from '@/theme';

export interface AppCardProps extends ViewProps {
  title?: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  footer?: React.ReactNode;
  onPress?: () => void;
  variant?: 'elevated' | 'outlined' | 'flat' | 'hero' | 'tinted';
}

export const AppCard: React.FC<AppCardProps> = ({
  title,
  subtitle,
  headerRight,
  footer,
  children,
  onPress,
  variant = 'elevated',
  style,
  ...props
}) => {
  const Container = onPress ? TouchableOpacity : View;
  const isHero = variant === 'hero';

  return (
    <Container
      activeOpacity={0.82}
      onPress={onPress}
      style={[styles.card, styles[variant], style]}
      {...props}
    >
      {(title || subtitle || headerRight) && (
        <View style={styles.header}>
          <View style={styles.headerTextContainer}>
            {title && (
              <Text style={[styles.title, isHero && styles.titleHero]}>{title}</Text>
            )}
            {subtitle && (
              <Text style={[styles.subtitle, isHero && styles.subtitleHero]}>
                {subtitle}
              </Text>
            )}
          </View>
          {headerRight && <View style={styles.headerRight}>{headerRight}</View>}
        </View>
      )}

      {children && <View style={styles.body}>{children}</View>}

      {footer && (
        <View style={[styles.footer, isHero && styles.footerHero]}>{footer}</View>
      )}
    </Container>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: spacing.base,
    marginBottom: spacing.md,
    overflow: 'hidden',
  },
  elevated: {
    ...shadows.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  outlined: {
    borderWidth: 1,
    borderColor: colors.border,
  },
  flat: {
    backgroundColor: colors.surfaceSecondary,
  },
  hero: {
    backgroundColor: colors.primaryDark,
    ...shadows.hover,
  },
  tinted: {
    backgroundColor: colors.lavenderSoft,
    borderWidth: 1,
    borderColor: colors.border,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.sm,
  },
  headerTextContainer: {
    flex: 1,
    minWidth: 0,
    marginRight: spacing.sm,
  },
  title: {
    fontSize: typography.sizes.bodyLg,
    lineHeight: 22,
    fontWeight: typography.weights.bold,
    color: colors.textPrimary,
    letterSpacing: -0.2,
  },
  titleHero: {
    color: colors.textInverse,
  },
  subtitle: {
    fontSize: typography.sizes.caption,
    lineHeight: 17,
    color: colors.textSecondary,
    marginTop: 2,
  },
  subtitleHero: {
    color: colors.lavenderSoft,
  },
  headerRight: {
    flexShrink: 0,
  },
  body: {
    marginVertical: spacing.xs,
    minWidth: 0,
  },
  footer: {
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  footerHero: {
    borderTopColor: 'rgba(226, 221, 231, 0.16)',
  },
});
