import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors, spacing, typography, radii } from '@/theme';

export type StatusVariant =
  | 'listed'
  | 'active'
  | 'lead'
  | 'benchChanged'
  | 'disposed'
  | 'inactive'
  | 'urgent'
  | 'neutral'
  | 'danger'
  | 'warning'
  | 'success';

export interface StatusBadgeProps {
  label: string;
  variant?: StatusVariant;
  showDot?: boolean;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  label,
  variant = 'active',
  showDot = true,
}) => {
  const getVariantStyles = () => {
    switch (variant) {
      case 'listed':
      case 'active':
      case 'success':
        return colors.status.active;
      case 'lead':
      case 'warning':
        return colors.status.lead;
      case 'benchChanged':
      case 'urgent':
      case 'danger':
        return colors.status.benchChanged;
      case 'disposed':
      case 'neutral':
        return colors.status.disposed;
      case 'inactive':
      default:
        return colors.status.inactive;
    }
  };

  const currentTheme = getVariantStyles();

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: currentTheme.bg,
          borderColor: currentTheme.border,
        },
      ]}
    >
      {showDot && (
        <View
          style={[
            styles.dot,
            {
              backgroundColor: currentTheme.text,
            },
          ]}
        />
      )}
      <Text style={[styles.text, { color: currentTheme.text }]}>{label}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs + 1,
    borderRadius: radii.full,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: spacing.xs,
  },
  text: {
    fontSize: typography.sizes.micro,
    fontWeight: typography.weights.bold,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
});
