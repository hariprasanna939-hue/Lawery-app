import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  Modal,
} from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Calendar, ChevronRight } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { typography, radii } from '@/theme/typography';
import { formatReadableDate, hearingIsoToLocalDate, parseHearingDateToIso } from '@/utils/date';

interface DatePickerFieldProps {
  label?: string;
  value: string;
  onChange: (isoDate: string) => void;
  minDate?: Date;
  error?: string;
}

export const DatePickerField: React.FC<DatePickerFieldProps> = ({
  label = 'Hearing Date',
  value,
  onChange,
  minDate,
  error,
}) => {
  const [showPicker, setShowPicker] = useState(false);
  const insets = useSafeAreaInsets();

  // Normalize minDate to beginning of today
  const defaultMinDate = React.useMemo(() => {
    if (minDate) return minDate;
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  }, [minDate]);

  // Current selected Date object
  const currentDate = React.useMemo(() => {
    if (value) {
      const iso = parseHearingDateToIso(value);
      if (iso) {
        const parsed = hearingIsoToLocalDate(iso);
        if (parsed && !Number.isNaN(parsed.getTime())) {
          return parsed;
        }
      }
    }
    return new Date();
  }, [value]);

  const [tempDate, setTempDate] = useState<Date>(currentDate);

  const readableDisplay = React.useMemo(() => {
    return formatReadableDate(value);
  }, [value]);

  const handleOpenPicker = () => {
    setTempDate(currentDate);
    setShowPicker(true);
  };

  const handleAndroidChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    setShowPicker(false);
    if (event.type === 'set' && selectedDate) {
      const year = selectedDate.getFullYear();
      const month = String(selectedDate.getMonth() + 1).padStart(2, '0');
      const day = String(selectedDate.getDate()).padStart(2, '0');
      onChange(`${year}-${month}-${day}`);
    }
  };

  const handleIosConfirm = () => {
    const year = tempDate.getFullYear();
    const month = String(tempDate.getMonth() + 1).padStart(2, '0');
    const day = String(tempDate.getDate()).padStart(2, '0');
    onChange(`${year}-${month}-${day}`);
    setShowPicker(false);
  };

  // Web input helper
  const handleWebChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const dateStr = e.target.value;
    if (dateStr) {
      onChange(dateStr);
    }
  };

  const todayIso = React.useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }, []);

  return (
    <View style={styles.container}>
      {label && <Text style={styles.label}>{label}</Text>}

      <TouchableOpacity
        style={[
          styles.fieldCard,
          showPicker && styles.fieldCardActive,
          Boolean(error) && styles.fieldCardError,
        ]}
        onPress={handleOpenPicker}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={`Hearing date selector. Currently selected: ${readableDisplay || 'No date selected'}`}
      >
        <View style={styles.iconCircle}>
          <Calendar size={18} color={colors.primary} />
        </View>

        <View style={styles.textContainer}>
          {readableDisplay ? (
            <>
              <Text style={styles.valueText}>{readableDisplay}</Text>
              <Text style={styles.subtext}>Tap to change scheduled date</Text>
            </>
          ) : (
            <Text style={styles.placeholderText}>Select hearing date...</Text>
          )}
        </View>

        <ChevronRight size={18} color={colors.textTertiary} />

        {/* Web invisible date input fallback to trigger native browser calendar */}
        {Platform.OS === 'web' && (
          <input
            type="date"
            min={todayIso}
            value={parseHearingDateToIso(value) || ''}
            onChange={handleWebChange}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              height: '100%',
              opacity: 0,
              cursor: 'pointer',
            }}
          />
        )}
      </TouchableOpacity>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      {/* Android Native Picker */}
      {Platform.OS === 'android' && showPicker && (
        <DateTimePicker
          value={currentDate}
          mode="date"
          display="default"
          minimumDate={defaultMinDate}
          onChange={handleAndroidChange}
        />
      )}

      {/* iOS Modal Spinner / Wheel Picker */}
      {Platform.OS === 'ios' && (
        <Modal
          visible={showPicker}
          transparent
          animationType="fade"
          onRequestClose={() => setShowPicker(false)}
        >
          <TouchableOpacity
            style={styles.modalOverlay}
            activeOpacity={1}
            onPress={() => setShowPicker(false)}
          >
            <View
              style={[
                styles.iosPickerContainer,
                { paddingBottom: Math.max(insets.bottom, spacing.base) },
              ]}
              onStartShouldSetResponder={() => true}
            >
              <View style={styles.iosHeaderRow}>
                <TouchableOpacity
                  onPress={() => setShowPicker(false)}
                  style={styles.iosHeaderButton}
                >
                  <Text style={styles.iosCancelText}>Cancel</Text>
                </TouchableOpacity>
                <Text style={styles.iosTitleText}>Select Hearing Date</Text>
                <TouchableOpacity
                  onPress={handleIosConfirm}
                  style={styles.iosHeaderButton}
                >
                  <Text style={styles.iosDoneText}>Done</Text>
                </TouchableOpacity>
              </View>

              <DateTimePicker
                value={tempDate}
                mode="date"
                display="spinner"
                minimumDate={defaultMinDate}
                onChange={(_, d) => {
                  if (d) setTempDate(d);
                }}
                textColor={colors.textPrimary}
                style={{ height: 216 }}
              />
            </View>
          </TouchableOpacity>
        </Modal>
      )}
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
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  iosPickerContainer: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.md,
  },
  iosHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  iosHeaderButton: {
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xxs,
  },
  iosCancelText: {
    fontSize: typography.sizes.body,
    color: colors.textSecondary,
    fontFamily: typography.fontMedium,
    fontWeight: typography.weights.medium,
  },
  iosDoneText: {
    fontSize: typography.sizes.body,
    color: colors.primary,
    fontFamily: typography.fontBold,
    fontWeight: typography.weights.bold,
  },
  iosTitleText: {
    fontSize: typography.sizes.body,
    color: colors.textPrimary,
    fontFamily: typography.fontSemiBold,
    fontWeight: typography.weights.semibold,
  },
});
