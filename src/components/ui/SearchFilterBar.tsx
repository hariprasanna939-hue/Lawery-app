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
import { colors, spacing, typography, radii } from '@/theme';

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
        leftIcon={<Search size={16} color={colors.textSecondary} />}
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
              activeOpacity={0.7}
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
    marginBottom: spacing.xs,
  },
  filterScroll: {
    flexDirection: 'row',
    gap: spacing.xs,
    paddingVertical: spacing.xxs,
  },
  filterChip: {
    paddingVertical: spacing.xs + 2,
    paddingHorizontal: spacing.md,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceSecondary,
  },
  filterChipActive: {
    backgroundColor: colors.primary,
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
