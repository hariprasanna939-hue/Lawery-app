import React, { useRef, useEffect, useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  Platform,
  Modal,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { typography, radii, shadows } from '@/theme/typography';
import { Clock, ChevronRight } from 'lucide-react-native';

const ITEM_HEIGHT = 42;
const VISIBLE_ITEMS = 5;
const WHEEL_HEIGHT = ITEM_HEIGHT * VISIBLE_ITEMS; // 210px
const PADDING_VERTICAL = (WHEEL_HEIGHT - ITEM_HEIGHT) / 2; // 84px

const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
const PERIODS = ['AM', 'PM'];

export function formatDisplayTime(value: string | undefined | null): string {
  if (!value || typeof value !== 'string' || !value.trim()) return '';
  const trimmed = value.trim();
  const match12 = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (match12) {
    let h = parseInt(match12[1], 10);
    const m = match12[2];
    let p = match12[3] ? match12[3].toUpperCase() : '';
    if (!p) {
      p = h >= 12 ? 'PM' : 'AM';
      if (h > 12) h -= 12;
      if (h === 0) h = 12;
    }
    return `${String(h).padStart(2, '0')}:${m} ${p}`;
  }
  const match24 = trimmed.match(/^(\d{1,2}):(\d{2})$/);
  if (match24) {
    const rawH = parseInt(match24[1], 10);
    const m = match24[2];
    const p = rawH >= 12 ? 'PM' : 'AM';
    const h = rawH >= 12 ? (rawH === 12 ? 12 : rawH - 12) : (rawH === 0 ? 12 : rawH);
    return `${String(h).padStart(2, '0')}:${m} ${p}`;
  }
  return trimmed;
}

interface WheelColumnProps {
  items: string[];
  selectedIndex: number;
  onSelect: (index: number) => void;
  width?: number | string;
  formatLabel?: (item: string) => string;
}

const WheelColumn: React.FC<WheelColumnProps> = React.memo(({
  items,
  selectedIndex,
  onSelect,
  width = 68,
  formatLabel,
}) => {
  const scrollY = useRef(new Animated.Value(selectedIndex * ITEM_HEIGHT)).current;
  const scrollViewRef = useRef<any>(null);
  const isUserScrolling = useRef(false);

  useEffect(() => {
    if (!isUserScrolling.current) {
      scrollViewRef.current?.scrollTo({
        y: selectedIndex * ITEM_HEIGHT,
        animated: true,
      });
      scrollY.setValue(selectedIndex * ITEM_HEIGHT);
    }
  }, [selectedIndex, scrollY]);

  const handleScrollEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const offsetY = e.nativeEvent.contentOffset.y;
      const rawIndex = Math.round(offsetY / ITEM_HEIGHT);
      const clampedIndex = Math.max(0, Math.min(rawIndex, items.length - 1));
      isUserScrolling.current = false;
      if (clampedIndex !== selectedIndex) {
        onSelect(clampedIndex);
      }
    },
    [items.length, onSelect, selectedIndex]
  );

  return (
    <View style={[styles.columnContainer, { width: width as any }]}>
      <Animated.ScrollView
        ref={scrollViewRef}
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        snapToInterval={ITEM_HEIGHT}
        snapToAlignment="center"
        decelerationRate="fast"
        bounces={false}
        contentContainerStyle={{
          paddingVertical: PADDING_VERTICAL,
        }}
        onScrollBeginDrag={() => {
          isUserScrolling.current = true;
        }}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: Platform.OS !== 'web' }
        )}
        scrollEventThrottle={16}
        onMomentumScrollEnd={handleScrollEnd}
        onScrollEndDrag={(e) => {
          if (Platform.OS === 'web') {
            handleScrollEnd(e);
          }
        }}
      >
        {items.map((item, index) => {
          const inputRange = [
            (index - 2) * ITEM_HEIGHT,
            (index - 1) * ITEM_HEIGHT,
            index * ITEM_HEIGHT,
            (index + 1) * ITEM_HEIGHT,
            (index + 2) * ITEM_HEIGHT,
          ];

          const opacity = scrollY.interpolate({
            inputRange,
            outputRange: [0.2, 0.45, 1, 0.45, 0.2],
            extrapolate: 'clamp',
          });

          const scale = scrollY.interpolate({
            inputRange,
            outputRange: [0.88, 0.94, 1.08, 0.94, 0.88],
            extrapolate: 'clamp',
          });

          return (
            <TouchableOpacity
              key={`${item}-${index}`}
              activeOpacity={0.8}
              onPress={() => {
                scrollViewRef.current?.scrollTo({
                  y: index * ITEM_HEIGHT,
                  animated: true,
                });
                onSelect(index);
              }}
              style={styles.itemContainer}
            >
              <Animated.View style={{ opacity, transform: [{ scale }] }}>
                <Text
                  style={[
                    styles.itemText,
                    index === selectedIndex && styles.itemTextSelected,
                  ]}
                >
                  {formatLabel ? formatLabel(item) : item}
                </Text>
              </Animated.View>
            </TouchableOpacity>
          );
        })}
      </Animated.ScrollView>
    </View>
  );
});

WheelColumn.displayName = 'WheelColumn';

interface IPhoneTimeWheelPickerProps {
  label?: string;
  value: string; // e.g. "10:30 AM", "14:45", or ""
  onChange: (timeString: string) => void;
  error?: string;
  showPresets?: boolean;
}

export const IPhoneTimeWheelPicker: React.FC<IPhoneTimeWheelPickerProps> = ({
  label = 'Hearing Time',
  value,
  onChange,
  error,
  showPresets = true,
}) => {
  const [showModal, setShowModal] = useState(false);
  const insets = useSafeAreaInsets();

  // Formatted display for compact input-style card
  const displayValue = useMemo(() => formatDisplayTime(value), [value]);

  // Working temporary time while bottom sheet is open
  const [tempTime, setTempTime] = useState<string>(displayValue || '10:00 AM');

  const { hourIndex, minuteIndex, periodIndex } = useMemo(() => {
    let h = 10;
    let m = 0;
    let p = 'AM';

    const source = tempTime || displayValue || '10:00 AM';
    const trimmed = source.trim();
    const match12 = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
    if (match12) {
      h = parseInt(match12[1], 10);
      m = parseInt(match12[2], 10);
      if (match12[3]) {
        p = match12[3].toUpperCase();
      } else if (h >= 12) {
        p = 'PM';
        if (h > 12) h -= 12;
      }
    } else {
      const match24 = trimmed.match(/^(\d{1,2}):(\d{2})$/);
      if (match24) {
        const rawH = parseInt(match24[1], 10);
        m = parseInt(match24[2], 10);
        if (rawH >= 12) {
          p = 'PM';
          h = rawH === 12 ? 12 : rawH - 12;
        } else {
          p = 'AM';
          h = rawH === 0 ? 12 : rawH;
        }
      }
    }

    if (h < 1 || h > 12) h = 10;
    if (m < 0 || m > 59) m = 0;
    if (p !== 'AM' && p !== 'PM') p = 'AM';

    const hIdx = HOURS.indexOf(String(h).padStart(2, '0'));
    const mIdx = MINUTES.indexOf(String(m).padStart(2, '0'));
    const pIdx = PERIODS.indexOf(p);

    return {
      hourIndex: hIdx >= 0 ? hIdx : 9,
      minuteIndex: mIdx >= 0 ? mIdx : 0,
      periodIndex: pIdx >= 0 ? pIdx : 0,
    };
  }, [tempTime, displayValue]);

  const handleOpenModal = () => {
    setTempTime(displayValue || '10:00 AM');
    setShowModal(true);
  };

  const handleCancel = () => {
    setShowModal(false);
  };

  const handleDone = () => {
    const formatted = tempTime || `${HOURS[hourIndex]}:${MINUTES[minuteIndex]} ${PERIODS[periodIndex]}`;
    onChange(formatted);
    setShowModal(false);
  };

  const handleHourSelect = useCallback(
    (index: number) => {
      const newHour = HOURS[index];
      const curMinute = MINUTES[minuteIndex];
      const curPeriod = PERIODS[periodIndex];
      setTempTime(`${newHour}:${curMinute} ${curPeriod}`);
    },
    [minuteIndex, periodIndex]
  );

  const handleMinuteSelect = useCallback(
    (index: number) => {
      const curHour = HOURS[hourIndex];
      const newMinute = MINUTES[index];
      const curPeriod = PERIODS[periodIndex];
      setTempTime(`${curHour}:${newMinute} ${curPeriod}`);
    },
    [hourIndex, periodIndex]
  );

  const handlePeriodSelect = useCallback(
    (index: number) => {
      const curHour = HOURS[hourIndex];
      const curMinute = MINUTES[minuteIndex];
      const newPeriod = PERIODS[index];
      setTempTime(`${curHour}:${curMinute} ${newPeriod}`);
    },
    [hourIndex, minuteIndex]
  );

  const PRESETS = ['10:00 AM', '11:30 AM', '02:00 PM', '03:30 PM'];
  const formattedWheelDisplay = `${HOURS[hourIndex]}:${MINUTES[minuteIndex]} ${PERIODS[periodIndex]}`;

  return (
    <View style={styles.container}>
      {label && <Text style={styles.label}>{label}</Text>}

      {/* Compact Input-Style Card matching DatePickerField */}
      <TouchableOpacity
        testID="time-picker-field"
        style={[
          styles.fieldCard,
          showModal && styles.fieldCardActive,
          Boolean(error) && styles.fieldCardError,
        ]}
        onPress={handleOpenModal}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={`Hearing time selector. Currently selected: ${displayValue || 'No time selected'}`}
      >
        <View style={styles.iconCircle}>
          <Clock size={18} color={colors.primary} />
        </View>

        <View style={styles.textContainer}>
          {displayValue ? (
            <>
              <Text style={styles.valueText}>{displayValue}</Text>
              <Text style={styles.subtext}>Tap to change scheduled time</Text>
            </>
          ) : (
            <Text style={styles.placeholderText}>Select hearing time...</Text>
          )}
        </View>

        <ChevronRight size={18} color={colors.textTertiary} />
      </TouchableOpacity>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      {/* Native-Style Bottom Sheet Modal */}
      <Modal
        visible={showModal}
        transparent
        animationType="slide"
        onRequestClose={handleCancel}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={handleCancel}
        >
          <View
            style={[
              styles.bottomSheetContainer,
              { paddingBottom: Math.max(insets.bottom, spacing.base) },
            ]}
            onStartShouldSetResponder={() => true}
          >
            {/* iOS-Style Drag Handle */}
            <View style={styles.dragHandle} />

            {/* Header with Cancel, Title, and Done */}
            <View style={styles.headerRow}>
              <TouchableOpacity
                onPress={handleCancel}
                style={styles.headerButton}
                accessibilityRole="button"
                accessibilityLabel="Cancel time selection"
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>

              <Text style={styles.sheetTitle}>Select Hearing Time</Text>

              <TouchableOpacity
                onPress={handleDone}
                style={styles.headerButton}
                accessibilityRole="button"
                accessibilityLabel="Confirm time selection"
              >
                <Text style={styles.doneText}>Done</Text>
              </TouchableOpacity>
            </View>

            {/* Live Selected Time Preview Pill */}
            <View style={styles.livePreviewRow}>
              <View style={styles.livePill} testID="live-preview-pill">
                <Clock size={14} color={colors.primary} style={{ marginRight: 6 }} />
                <Text style={styles.livePillText} testID="live-preview-time">{formattedWheelDisplay}</Text>
              </View>
            </View>

            {/* 3D Scrolling Wheel Container */}
            <View style={styles.wheelCard}>
              {/* Center Highlight Bar */}
              <View style={styles.highlightBar} pointerEvents="none" />

              {/* Fading Top Gradient Mask */}
              <View style={styles.topFade} pointerEvents="none" />

              {/* Wheel Columns */}
              <View style={styles.wheelsRow}>
                {/* Hours Wheel */}
                <WheelColumn
                  items={HOURS}
                  selectedIndex={hourIndex}
                  onSelect={handleHourSelect}
                  width={72}
                />

                {/* Center Colon */}
                <View style={styles.colonContainer} pointerEvents="none">
                  <Text style={styles.colonText}>:</Text>
                </View>

                {/* Minutes Wheel */}
                <WheelColumn
                  items={MINUTES}
                  selectedIndex={minuteIndex}
                  onSelect={handleMinuteSelect}
                  width={72}
                />

                {/* AM / PM Wheel */}
                <WheelColumn
                  items={PERIODS}
                  selectedIndex={periodIndex}
                  onSelect={handlePeriodSelect}
                  width={72}
                />
              </View>

              {/* Fading Bottom Gradient Mask */}
              <View style={styles.bottomFade} pointerEvents="none" />
            </View>

            {/* Quick Time Presets inside bottom sheet */}
            {showPresets && (
              <View style={styles.presetsContainer}>
                <Text style={styles.presetsTitle}>Quick Presets</Text>
                <View style={styles.presetsRow}>
                  {PRESETS.map((t) => {
                    const isSelected = formattedWheelDisplay === t;
                    return (
                      <TouchableOpacity
                        key={t}
                        style={[styles.presetChip, isSelected && styles.presetChipActive]}
                        onPress={() => setTempTime(t)}
                        activeOpacity={0.7}
                      >
                        <Text
                          style={[
                            styles.presetText,
                            isSelected && styles.presetTextActive,
                          ]}
                        >
                          {t}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  label: {
    fontSize: typography.sizes.caption,
    fontFamily: typography.fontSemiBold,
    fontWeight: typography.weights.semibold,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  fieldCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    position: 'relative',
  },
  fieldCardActive: {
    borderColor: colors.primary,
  },
  fieldCardError: {
    borderColor: colors.danger,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: radii.sm,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  textContainer: {
    flex: 1,
  },
  valueText: {
    fontSize: typography.sizes.bodyLg,
    fontFamily: typography.fontBold,
    fontWeight: typography.weights.bold,
    color: colors.textPrimary,
  },
  subtext: {
    fontSize: typography.sizes.micro + 1,
    fontFamily: typography.fontRegular,
    fontWeight: typography.weights.regular,
    color: colors.textTertiary,
    marginTop: 1,
  },
  placeholderText: {
    fontSize: typography.sizes.bodySm,
    fontFamily: typography.fontRegular,
    fontWeight: typography.weights.regular,
    color: colors.textTertiary,
  },
  errorText: {
    fontSize: typography.sizes.caption,
    color: colors.danger,
    marginTop: 4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  bottomSheetContainer: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    paddingHorizontal: spacing.md,
    paddingBottom: Platform.OS === 'ios' ? spacing.xl + 12 : spacing.lg,
    ...shadows.modal,
  },
  dragHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 4,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  headerButton: {
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xxs,
  },
  cancelText: {
    fontSize: typography.sizes.body,
    color: colors.textSecondary,
    fontFamily: typography.fontMedium,
    fontWeight: typography.weights.medium,
  },
  sheetTitle: {
    fontSize: typography.sizes.bodyLg,
    color: colors.textPrimary,
    fontFamily: typography.fontSemiBold,
    fontWeight: typography.weights.semibold,
  },
  doneText: {
    fontSize: typography.sizes.body,
    color: colors.primary,
    fontFamily: typography.fontBold,
    fontWeight: typography.weights.bold,
  },
  livePreviewRow: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: spacing.sm,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radii.full,
  },
  livePillText: {
    fontSize: typography.sizes.body,
    fontFamily: typography.fontBold,
    fontWeight: typography.weights.bold,
    color: colors.primary,
  },
  wheelCard: {
    height: WHEEL_HEIGHT,
    backgroundColor: colors.inputBackground,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'center',
    marginVertical: spacing.xs,
  },
  highlightBar: {
    position: 'absolute',
    top: PADDING_VERTICAL,
    left: spacing.sm,
    right: spacing.sm,
    height: ITEM_HEIGHT,
    backgroundColor: '#FFFFFF',
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: colors.primary,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
    zIndex: 1,
  },
  topFade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: PADDING_VERTICAL - 4,
    backgroundColor: 'rgba(248, 250, 252, 0.85)',
    zIndex: 3,
  },
  bottomFade: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: PADDING_VERTICAL - 4,
    backgroundColor: 'rgba(248, 250, 252, 0.85)',
    zIndex: 3,
  },
  wheelsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    height: WHEEL_HEIGHT,
    zIndex: 2,
  },
  columnContainer: {
    height: WHEEL_HEIGHT,
    overflow: 'hidden',
  },
  itemContainer: {
    height: ITEM_HEIGHT,
    justifyContent: 'center',
    alignItems: 'center',
  },
  itemText: {
    fontSize: 20,
    fontFamily: typography.fontMedium,
    fontWeight: typography.weights.medium,
    color: colors.textPrimary,
  },
  itemTextSelected: {
    fontSize: 22,
    fontFamily: typography.fontBold,
    fontWeight: typography.weights.bold,
    color: colors.primary,
  },
  colonContainer: {
    height: WHEEL_HEIGHT,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
    zIndex: 2,
  },
  colonText: {
    fontSize: 22,
    fontFamily: typography.fontBold,
    fontWeight: typography.weights.bold,
    color: colors.primary,
    lineHeight: 24,
  },
  presetsContainer: {
    marginTop: spacing.xs,
    paddingTop: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  presetsTitle: {
    fontSize: typography.sizes.micro + 1,
    fontFamily: typography.fontSemiBold,
    fontWeight: typography.weights.semibold,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing.xs,
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  presetChip: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 6,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  presetChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  presetText: {
    fontSize: typography.sizes.caption,
    fontFamily: typography.fontMedium,
    fontWeight: typography.weights.medium,
    color: colors.textSecondary,
  },
  presetTextActive: {
    color: colors.white,
    fontFamily: typography.fontSemiBold,
    fontWeight: typography.weights.semibold,
  },
});
