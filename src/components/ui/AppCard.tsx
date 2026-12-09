import React from 'react';
import { View, Text, StyleSheet, ViewProps, TouchableOpacity } from 'react-native';
import { colors, spacing, typography, radii, shadows } from '@/theme';

export interface AppCardProps extends ViewProps {
  title?: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  footer?: React.ReactNode;
  onPress?: () => void;
  variant?: 'elevated' | 'outlined' | 'flat';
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

  return (
    <Container
      activeOpacity={0.7}
      onPress={onPress}
      style={[styles.card, styles[variant], style]}
      {...props}
    >
      {(title || subtitle || headerRight) && (
        <View style={styles.header}>
          <View style={styles.headerTextContainer}>
            {title && <Text style={styles.title}>{title}</Text>}
            {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
          </View>
          {headerRight && <View style={styles.headerRight}>{headerRight}</View>}
        </View>
      )}

      {children && <View style={styles.body}>{children}</View>}

      {footer && <View style={styles.footer}>{footer}</View>}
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
  },
  subtitle: {
    fontSize: typography.sizes.caption,
    lineHeight: 17,
    color: colors.textSecondary,
    marginTop: spacing.xxs,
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
});
