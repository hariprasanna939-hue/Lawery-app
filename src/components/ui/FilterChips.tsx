import React from 'react';
import { ScrollView, TouchableOpacity, Text, StyleSheet, ViewStyle } from 'react-native';
import { colors, spacing, typography, radii, shadows } from '@/theme';

export interface FilterChipsProps {
  items: string[];
  activeIndex: number;
  onSelect: (index: number) => void;
  style?: ViewStyle;
}

export const FilterChips: React.FC<FilterChipsProps> = ({
  items,
  activeIndex,
  onSelect,
  style,
}) => {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[styles.scrollContent, style]}
    >
      {items.map((item, idx) => {
        const isActive = activeIndex === idx;
        return (
          <TouchableOpacity
            key={item}
            activeOpacity={0.78}
            onPress={() => onSelect(idx)}
            style={[styles.chip, isActive && styles.chipActive]}
          >
            <Text style={[styles.chipText, isActive && styles.chipTextActive]}>
              {item}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scrollContent: {
    flexDirection: 'row',
    gap: spacing.xs + 2,
    paddingVertical: spacing.xxs,
  },
  chip: {
    paddingVertical: spacing.xs + 3,
    paddingHorizontal: spacing.md + 2,
    borderRadius: radii.full,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.primaryDark,
    borderColor: colors.primaryDark,
    ...shadows.sm,
  },
  chipText: {
    fontSize: typography.sizes.caption,
    fontWeight: typography.weights.medium,
    color: colors.textSecondary,
  },
  chipTextActive: {
    color: colors.primaryForeground,
    fontWeight: typography.weights.bold,
  },
});
