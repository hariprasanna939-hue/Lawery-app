import React from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ViewStyle,
} from 'react-native';
import { Search } from 'lucide-react-native';
import { Input } from './Input';
import { colors, spacing, typography, radii, shadows } from '@/theme';

export interface SearchFilterBarProps {
  searchPlaceholder?: string;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  filters: string[];
  activeFilterIndex: number;
  onSelectFilter: (index: number) => void;
  containerStyle?: ViewStyle;
}

export const SearchFilterBar: React.FC<SearchFilterBarProps> = ({
  searchPlaceholder = 'Search...',
  searchQuery,
  onSearchChange,
  filters,
  activeFilterIndex,
  onSelectFilter,
  containerStyle,
}) => {
  return (
    <View style={[styles.container, containerStyle]}>
      <Input
        placeholder={searchPlaceholder}
        value={searchQuery}
        onChangeText={onSearchChange}
        leftIcon={<Search size={17} color={colors.textSecondary} />}
        containerStyle={styles.searchInputContainer}
      />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterScroll}
      >
        {filters.map((filter, idx) => {
          const isActive = activeFilterIndex === idx;
          return (
            <TouchableOpacity
              key={filter}
              activeOpacity={0.78}
              onPress={() => onSelectFilter(idx)}
              style={[styles.filterChip, isActive && styles.filterChipActive]}
            >
              <Text
                style={[
                  styles.filterText,
                  isActive && styles.filterTextActive,
                ]}
              >
                {filter}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing.md,
  },
  searchInputContainer: {
    marginBottom: spacing.sm,
  },
  filterScroll: {
    flexDirection: 'row',
    gap: spacing.xs + 2,
    paddingVertical: spacing.xxs,
  },
  filterChip: {
    paddingVertical: spacing.xs + 3,
    paddingHorizontal: spacing.md + 2,
    borderRadius: radii.full,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterChipActive: {
    backgroundColor: colors.primaryDark,
    borderColor: colors.primaryDark,
    ...shadows.sm,
  },
  filterText: {
    fontSize: typography.sizes.caption,
    fontWeight: typography.weights.medium,
    color: colors.textSecondary,
  },
  filterTextActive: {
    color: colors.primaryForeground,
    fontWeight: typography.weights.bold,
  },
});
