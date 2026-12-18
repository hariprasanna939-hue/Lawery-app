import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  Alert,
  RefreshControl,
  useWindowDimensions,
  Platform,
} from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  Check,
  Plus,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { LoadingState } from '@/components/ui/LoadingState';
import { calendarService } from '@/services/calendar.service';
import { CalendarEvent } from '@/types';
import { colors, spacing, typography, radii } from '@/theme';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;

type EventKind = 'hearing' | 'meeting' | 'deadline';

const EVENT_TYPE_OPTIONS: {
  key: EventKind;
  label: string;
  Icon: LucideIcon;
}[] = [
  { key: 'hearing', label: 'Hearing', Icon: Building2 },
  { key: 'meeting', label: 'Meeting', Icon: Users },
  { key: 'deadline', label: 'Deadline', Icon: AlertCircle },
];

type CalendarCell = {
  key: string;
  day: number;
  year: number;
  month: number;
  inCurrentMonth: boolean;
  dateStr: string;
};

function formatIsoDate(year: number, monthIdx: number, day: number): string {
  return `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function getAdjacentMonth(year: number, monthIdx: number, offset: -1 | 1) {
  if (offset === -1) {
    return monthIdx === 0
      ? { year: year - 1, month: 11 }
      : { year, month: monthIdx - 1 };
  }
  return monthIdx === 11
    ? { year: year + 1, month: 0 }
    : { year, month: monthIdx + 1 };
}

function getEventTone(type?: string) {
  switch ((type || '').toLowerCase()) {
    case 'hearing':
      return {
        label: 'Hearing',
        pillBg: '#FEF2F2',
        pillText: '#B91C1C',
        dot: '#DC2626',
        rail: '#DC2626',
      };
    case 'deadline':
      return {
        label: 'Deadline',
        pillBg: '#FFF7ED',
        pillText: '#C2410C',
        dot: '#EA580C',
        rail: '#EA580C',
      };
    default:
      return {
        label: 'Meeting',
        pillBg: '#F4F4F5',
        pillText: '#3F3F46',
        dot: colors.primaryDark,
        rail: colors.primaryDark,
      };
  }
}

export default function CalendarScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const queryClient = useQueryClient();

  const isCompact = width < 360;
  const isTablet = width >= 680;
  const dayCircleSize = isCompact ? 34 : 40;

  const now = new Date();
  const todayYear = now.getFullYear();
  const todayMonth = now.getMonth();
  const todayDay = now.getDate();

  useFocusEffect(
    useCallback(() => {
      queryClient.invalidateQueries({ queryKey: ['calendar-events'] });
      queryClient.invalidateQueries({ queryKey: ['calendar-agenda'] });
      queryClient.invalidateQueries({ queryKey: ['calendar-checklist'] });
    }, [queryClient])
  );

  const [currentYear, setCurrentYear] = useState(todayYear);
  const [currentMonth, setCurrentMonth] = useState(todayMonth);
  const [selectedDay, setSelectedDay] = useState(todayDay);
  const [modalVisible, setModalVisible] = useState(false);

  // New Event Form State
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventTime, setNewEventTime] = useState('');
  const [newEventType, setNewEventType] = useState<EventKind>('hearing');
  const [relatedCase, setRelatedCase] = useState('');
  const [newTaskText, setNewTaskText] = useState('');
  const [isTaskFocused, setIsTaskFocused] = useState(false);

  const {
    data: eventsMap = {},
    isLoading: eventsLoading,
    refetch: refetchEvents,
    isRefetching: eventsRefetching,
  } = useQuery({
    queryKey: ['calendar-events', currentYear, currentMonth],
    queryFn: () => calendarService.getEventsMap(),
  });

  const { data: agenda = [], refetch: refetchAgenda } = useQuery({
    queryKey: ['calendar-agenda'],
    queryFn: () => calendarService.getAgenda(),
  });

  const { data: checklist = [], refetch: refetchChecklist } = useQuery({
    queryKey: ['calendar-checklist'],
    queryFn: () => calendarService.getChecklist(),
  });

  const handleRefresh = useCallback(() => {
    void refetchEvents();
    void refetchAgenda();
    void refetchChecklist();
  }, [refetchAgenda, refetchChecklist, refetchEvents]);

  const toggleTaskMutation = useMutation({
    mutationFn: (taskId: string) => calendarService.toggleTask(taskId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['calendar-checklist'] });
    },
  });

  const addTaskMutation = useMutation({
    mutationFn: (task: string) => calendarService.addTask(task),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['calendar-checklist'] });
      setNewTaskText('');
    },
    onError: (err: Error) => {
      Alert.alert('Cannot Add Task', err.message);
    },
  });

  const deleteTaskMutation = useMutation({
    mutationFn: (taskId: string) => calendarService.deleteTask(taskId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['calendar-checklist'] });
    },
  });

  const deleteEventMutation = useMutation({
    mutationFn: (eventId: string) => calendarService.deleteEvent(eventId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['calendar-events'] });
      queryClient.invalidateQueries({ queryKey: ['calendar-agenda'] });
      Alert.alert(
        'Event Removed',
        'The calendar event has been removed from your docket.'
      );
    },
  });

  const createEventMutation = useMutation({
    mutationFn: (newEvent: Omit<CalendarEvent, 'id'>) =>
      calendarService.createEvent(newEvent),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['calendar-events'] });
      queryClient.invalidateQueries({ queryKey: ['calendar-agenda'] });
      setNewEventTitle('');
      setNewEventTime('');
      setRelatedCase('');
      setModalVisible(false);
      Alert.alert('Event Scheduled', 'Calendar item added to firm docket.');
    },
    onError: (err: Error) => {
      Alert.alert('Cannot Schedule Event', err.message);
    },
  });

  const handlePrevMonth = () => {
    const prev = getAdjacentMonth(currentYear, currentMonth, -1);
    setCurrentYear(prev.year);
    setCurrentMonth(prev.month);
    setSelectedDay(1);
  };

  const handleNextMonth = () => {
    const next = getAdjacentMonth(currentYear, currentMonth, 1);
    setCurrentYear(next.year);
    setCurrentMonth(next.month);
    setSelectedDay(1);
  };

  const handleJumpToday = () => {
    setCurrentYear(todayYear);
    setCurrentMonth(todayMonth);
    setSelectedDay(todayDay);
  };

  const handleSelectCell = (cell: CalendarCell) => {
    if (!cell.inCurrentMonth) {
      setCurrentYear(cell.year);
      setCurrentMonth(cell.month);
    }
    setSelectedDay(cell.day);
  };

  const handleCreateEvent = () => {
    if (!newEventTitle.trim() || !newEventTime.trim()) {
      Alert.alert('Required Fields', 'Please enter event title and time.');
      return;
    }

    const dateStr = formatIsoDate(currentYear, currentMonth, selectedDay);

    createEventMutation.mutate({
      title: newEventTitle.trim(),
      time: newEventTime.trim(),
      type: newEventType,
      date: dateStr,
      relatedCaseId: relatedCase.trim(),
    });
  };

  const handleAddTask = () => {
    const trimmed = newTaskText.trim();
    if (!trimmed || addTaskMutation.isPending) return;
    addTaskMutation.mutate(trimmed);
  };

  // Build full 7-column calendar grid including faint leading/trailing days
  const calendarCells = useMemo<CalendarCell[]>(() => {
    const daysInMonth = calendarService.getDaysInMonth(currentYear, currentMonth);
    const firstDayOffset = calendarService.getFirstDayOffset(
      currentYear,
      currentMonth
    );

    const prevMeta = getAdjacentMonth(currentYear, currentMonth, -1);
    const prevMonthDays = calendarService.getDaysInMonth(
      prevMeta.year,
      prevMeta.month
    );
    const nextMeta = getAdjacentMonth(currentYear, currentMonth, 1);

    const cells: CalendarCell[] = [];

    for (let i = firstDayOffset - 1; i >= 0; i -= 1) {
      const day = prevMonthDays - i;
      cells.push({
        key: `prev-${prevMeta.year}-${prevMeta.month}-${day}`,
        day,
        year: prevMeta.year,
        month: prevMeta.month,
        inCurrentMonth: false,
        dateStr: formatIsoDate(prevMeta.year, prevMeta.month, day),
      });
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      cells.push({
        key: `cur-${currentYear}-${currentMonth}-${day}`,
        day,
        year: currentYear,
        month: currentMonth,
        inCurrentMonth: true,
        dateStr: formatIsoDate(currentYear, currentMonth, day),
      });
    }

    const remainder = cells.length % 7;
    const trailingCount = remainder === 0 ? 0 : 7 - remainder;
    for (let day = 1; day <= trailingCount; day += 1) {
      cells.push({
        key: `next-${nextMeta.year}-${nextMeta.month}-${day}`,
        day,
        year: nextMeta.year,
        month: nextMeta.month,
        inCurrentMonth: false,
        dateStr: formatIsoDate(nextMeta.year, nextMeta.month, day),
      });
    }

    return cells;
  }, [currentMonth, currentYear]);

  const selectedDateStr = formatIsoDate(currentYear, currentMonth, selectedDay);
  const dayEvents = eventsMap[selectedDateStr] || [];
  const isViewingToday =
    currentYear === todayYear &&
    currentMonth === todayMonth &&
    selectedDay === todayDay;

  const doneCount = checklist.filter((t) => t.done).length;
  const totalTasks = checklist.length;
  const progressPct = totalTasks > 0 ? Math.round((doneCount / totalTasks) * 100) : 0;

  const floatingBottomClearance = Math.max(insets.bottom, 12) + 108;

  return (
    <ScreenContainer
      scrollable
      contentContainerStyle={{ paddingBottom: floatingBottomClearance }}
      refreshControl={
        <RefreshControl
          refreshing={eventsRefetching}
          onRefresh={handleRefresh}
          colors={[colors.primaryDark]}
          tintColor={colors.primaryDark}
        />
      }
    >
      <View style={[styles.shell, isTablet && styles.tabletShell]}>
        {/* Minimal Centered Top Bar (matching reference layout) */}
        <View style={styles.topBar}>
          <View style={styles.topSideLeft}>
            {!isViewingToday ? (
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={handleJumpToday}
                style={styles.todayChip}
                accessibilityRole="button"
                accessibilityLabel="Jump to today"
              >
                <Text style={styles.todayChipText}>Today</Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.sidePlaceholder} />
            )}
          </View>

          <Text style={styles.topTitle} numberOfLines={1}>
            Court Calendar
          </Text>

          <View style={styles.topSideRight}>
            <TouchableOpacity
              activeOpacity={0.78}
              onPress={() => setModalVisible(true)}
              style={styles.topIconBtn}
              accessibilityRole="button"
              accessibilityLabel="Add calendar event"
            >
              <Plus size={21} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Minimalist Monochrome Calendar Card */}
        <View style={[styles.calendarCard, isCompact && styles.calendarCardCompact]}>
          {/* Bare Arrow Month Header */}
          <View style={styles.monthBar}>
            <TouchableOpacity
              activeOpacity={0.65}
              style={styles.monthArrowBtn}
              onPress={handlePrevMonth}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Previous month"
            >
              <ArrowLeft
                size={20}
                color={colors.textPrimary}
              />
            </TouchableOpacity>

            <Text style={styles.monthTitle}>
              {MONTH_NAMES[currentMonth]} {currentYear}
            </Text>

            <TouchableOpacity
              activeOpacity={0.65}
              style={styles.monthArrowBtn}
              onPress={handleNextMonth}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Next month"
            >
              <ArrowRight
                size={20}
                color={colors.textPrimary}
              />
            </TouchableOpacity>
          </View>

          {/* Muted 2-Letter Weekday Labels */}
          <View style={styles.weekdaysRow}>
            {WEEKDAYS.map((label) => (
              <Text key={label} style={styles.weekdayText}>
                {label}
              </Text>
            ))}
          </View>

          {/* Spacious 7-Column Date Grid */}
          {eventsLoading ? (
            <View style={styles.calendarLoadingWrap}>
              <LoadingState message="Loading calendar dates..." />
            </View>
          ) : (
            <View style={styles.grid}>
              {calendarCells.map((cell) => {
                const cellEvents = eventsMap[cell.dateStr] || [];
                const hasEvents = cellEvents.length > 0;
                const hasUrgent = cellEvents.some(
                  (e) =>
                    (e.type || '').toLowerCase() === 'hearing' ||
                    (e.type || '').toLowerCase() === 'deadline'
                );
                const isSelected =
                  cell.inCurrentMonth && cell.day === selectedDay;
                const isToday =
                  cell.year === todayYear &&
                  cell.month === todayMonth &&
                  cell.day === todayDay;

                return (
                  <View key={cell.key} style={styles.dayCellOuter}>
                    <TouchableOpacity
                      activeOpacity={0.72}
                      onPress={() => handleSelectCell(cell)}
                      style={[
                        styles.dayCircle,
                        {
                          width: dayCircleSize,
                          height: dayCircleSize,
                          borderRadius: dayCircleSize / 2,
                        },
                        isSelected && styles.dayCircleSelected,
                        !isSelected && isToday && styles.dayCircleToday,
                        !isSelected &&
                          !isToday &&
                          hasEvents &&
                          cell.inCurrentMonth &&
                          styles.dayCircleHasEvents,
                      ]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                      accessibilityLabel={`${MONTH_NAMES[cell.month]} ${cell.day}${
                        hasEvents
                          ? `, ${cellEvents.length} scheduled`
                          : ', no events'
                      }`}
                    >
                      <Text
                        style={[
                          styles.dayText,
                          !cell.inCurrentMonth && styles.dayTextOutside,
                          isToday && !isSelected && styles.dayTextToday,
                          hasEvents &&
                            !isSelected &&
                            cell.inCurrentMonth &&
                            styles.dayTextBold,
                          isSelected && styles.dayTextSelected,
                        ]}
                      >
                        {cell.day}
                      </Text>

                      {hasEvents && cell.inCurrentMonth && (
                        <View
                          style={[
                            styles.eventDot,
                            isSelected
                              ? styles.eventDotSelected
                              : hasUrgent
                              ? styles.eventDotUrgent
                              : styles.eventDotDefault,
                          ]}
                        />
                      )}
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          )}

          {/* Subtle Legend Row */}
          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.legendSwatch, styles.legendSelected]} />
              <Text style={styles.legendLabel}>Selected</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendSwatch, styles.legendToday]} />
              <Text style={styles.legendLabel}>Today</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, styles.eventDotUrgent]} />
              <Text style={styles.legendLabel}>Hearing</Text>
            </View>
          </View>

          {/* Signature Full-Width Dark Pill Action CTA */}
          <TouchableOpacity
            activeOpacity={0.88}
            onPress={() => setModalVisible(true)}
            style={styles.confirmPillBtn}
            accessibilityRole="button"
            accessibilityLabel={`Schedule event for ${MONTH_NAMES[currentMonth]} ${selectedDay}`}
          >
            <Plus size={18} color="#FFFFFF" />
            <Text style={styles.confirmPillText}>
              Schedule for {MONTH_SHORT[currentMonth]} {selectedDay}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Selected Day Docket Section */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionHeaderLeft}>
              <Text style={styles.sectionKicker}>SELECTED DATE</Text>
              <Text style={styles.sectionTitle}>
                {MONTH_NAMES[currentMonth]} {selectedDay}, {currentYear}
              </Text>
            </View>
            <View style={styles.countBadge}>
              <Text style={styles.countBadgeText}>{dayEvents.length}</Text>
            </View>
          </View>

          <View style={styles.surfaceCard}>
            {dayEvents.length > 0 ? (
              dayEvents.map((ev, idx) => {
                const tone = getEventTone(ev.type);
                const targetId = ev.caseId || ev.relatedCaseId;
                const isLast = idx === dayEvents.length - 1;

                return (
                  <View
                    key={ev.id || `${ev.time}-${ev.title}-${idx}`}
                    style={[styles.eventRow, !isLast && styles.rowBorder]}
                  >
                    <View style={styles.timeCol}>
                      <Text style={styles.timeText} numberOfLines={1}>
                        {ev.time}
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.timelineRail,
                        { backgroundColor: tone.rail },
                      ]}
                    />

                    <TouchableOpacity
                      activeOpacity={targetId ? 0.7 : 1}
                      disabled={!targetId}
                      onPress={() => {
                        if (targetId) {
                          router.push({
                            pathname: '/(app)/cases/[caseId]',
                            params: { caseId: targetId },
                          });
                        }
                      }}
                      style={styles.eventContent}
                      accessibilityRole={targetId ? 'button' : undefined}
                      accessibilityLabel={`Event: ${ev.title}${
                        targetId ? '. Tap to open case.' : ''
                      }`}
                    >
                      <Text style={styles.eventTitle} numberOfLines={2}>
                        {ev.title}
                      </Text>

                      {ev.court || ev.judge ? (
                        <Text style={styles.eventMeta} numberOfLines={1}>
                          {[ev.court, ev.judge].filter(Boolean).join(' · ')}
                        </Text>
                      ) : ev.relatedCaseId ? (
                        <Text style={styles.eventCaseLink} numberOfLines={1}>
                          {ev.relatedCaseId}
                        </Text>
                      ) : null}

                      <View style={styles.eventTagRow}>
                        <View
                          style={[
                            styles.eventPill,
                            { backgroundColor: tone.pillBg },
                          ]}
                        >
                          <View
                            style={[
                              styles.eventPillDot,
                              { backgroundColor: tone.dot },
                            ]}
                          />
                          <Text
                            style={[
                              styles.eventPillText,
                              { color: tone.pillText },
                            ]}
                          >
                            {tone.label}
                          </Text>
                        </View>
                      </View>
                    </TouchableOpacity>

                    {ev.id ? (
                      <TouchableOpacity
                        onPress={() => deleteEventMutation.mutate(ev.id!)}
                        style={styles.rowDeleteBtn}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        accessibilityRole="button"
                        accessibilityLabel="Delete event"
                      >
                        <X
                          size={16}
                          color={colors.textTertiary}
                        />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                );
              })
            ) : (
              <View style={styles.emptyBlock}>
                <View style={styles.emptyCircle}>
                  <Calendar
                    size={22}
                    color={colors.textTertiary}
                  />
                </View>
                <Text style={styles.emptyTitle}>Clear Schedule</Text>
                <Text style={styles.emptySub}>
                  No hearings or deadlines on {MONTH_SHORT[currentMonth]}{' '}
                  {selectedDay}.
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Today's Court Proceedings */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionHeaderLeft}>
              <Text style={styles.sectionKicker}>MASTER DOCKET</Text>
              <Text style={styles.sectionTitle}>Today&apos;s Proceedings</Text>
            </View>
            <View style={styles.countBadge}>
              <Text style={styles.countBadgeText}>{agenda.length}</Text>
            </View>
          </View>

          <View style={styles.surfaceCard}>
            {agenda.length > 0 ? (
              agenda.map((item, idx) => {
                const tone = getEventTone(item.type);
                const isLast = idx === agenda.length - 1;
                return (
                  <View
                    key={`${item.time}-${item.title}-${idx}`}
                    style={[styles.eventRow, !isLast && styles.rowBorder]}
                  >
                    <View style={styles.timeCol}>
                      <Text style={styles.timeText} numberOfLines={1}>
                        {item.time}
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.timelineRail,
                        { backgroundColor: tone.rail },
                      ]}
                    />

                    <View style={styles.eventContent}>
                      <Text style={styles.eventTitle} numberOfLines={2}>
                        {item.title}
                      </Text>
                      {item.case ? (
                        <Text style={styles.eventCaseLink} numberOfLines={1}>
                          {item.case}
                        </Text>
                      ) : null}
                    </View>

                    <View
                      style={[
                        styles.eventPill,
                        { backgroundColor: tone.pillBg },
                      ]}
                    >
                      <Text
                        style={[
                          styles.eventPillText,
                          { color: tone.pillText },
                        ]}
                      >
                        {tone.label}
                      </Text>
                    </View>
                  </View>
                );
              })
            ) : (
              <View style={styles.emptyCompact}>
                <Text style={styles.emptySub}>
                  No master court proceedings listed for today.
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Pre-Hearing Checklist */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionHeaderLeft}>
              <Text style={styles.sectionKicker}>READINESS</Text>
              <Text style={styles.sectionTitle}>Pre-Hearing Checklist</Text>
            </View>
            {totalTasks > 0 && (
              <Text style={styles.progressText}>
                {doneCount}/{totalTasks} done
              </Text>
            )}
          </View>

          <View style={styles.surfaceCard}>
            {totalTasks > 0 && (
              <View style={styles.progressTrack}>
                <View
                  style={[styles.progressFill, { width: `${progressPct}%` }]}
                />
              </View>
            )}

            {/* Inline Pill Add-Task Row */}
            <View
              style={[
                styles.taskComposer,
                isTaskFocused && styles.taskComposerFocused,
              ]}
            >
              <TextInput
                value={newTaskText}
                onChangeText={setNewTaskText}
                onFocus={() => setIsTaskFocused(true)}
                onBlur={() => setIsTaskFocused(false)}
                onSubmitEditing={handleAddTask}
                placeholder="Add preparation task..."
                placeholderTextColor={colors.textTertiary}
                returnKeyType="done"
                style={styles.taskInput}
              />
              <TouchableOpacity
                activeOpacity={0.82}
                disabled={!newTaskText.trim() || addTaskMutation.isPending}
                onPress={handleAddTask}
                style={[
                  styles.taskAddBtn,
                  (!newTaskText.trim() || addTaskMutation.isPending) &&
                    styles.taskAddBtnDisabled,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Add preparation task"
              >
                <Plus size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            {checklist.length === 0 ? (
              <View style={styles.emptyCompact}>
                <Text style={styles.emptySub}>
                  No preparation tasks yet. Add one above to track readiness.
                </Text>
              </View>
            ) : (
              checklist.map((t, idx) => {
                const isLast = idx === checklist.length - 1;
                return (
                  <View
                    key={t.id}
                    style={[styles.checkRow, !isLast && styles.rowBorder]}
                  >
                    <TouchableOpacity
                      activeOpacity={0.72}
                      style={styles.checkTouch}
                      onPress={() => toggleTaskMutation.mutate(t.id)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: t.done }}
                    >
                      <View
                        style={[
                          styles.checkCircle,
                          t.done && styles.checkCircleDone,
                        ]}
                      >
                        {t.done && (
                          <Check size={13} color="#FFFFFF" />
                        )}
                      </View>
                      <Text
                        style={[
                          styles.checkText,
                          t.done && styles.checkTextDone,
                        ]}
                      >
                        {t.task}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => deleteTaskMutation.mutate(t.id)}
                      style={styles.rowDeleteBtn}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      accessibilityRole="button"
                      accessibilityLabel="Delete task"
                    >
                      <X
                        size={16}
                        color={colors.textTertiary}
                      />
                    </TouchableOpacity>
                  </View>
                );
              })
            )}
          </View>
        </View>
      </View>

      {/* Add Event Bottom Sheet */}
      <BottomSheet
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        title="Schedule Event"
        scrollable
        footer={
          <View style={styles.modalActions}>
            <Button
              title="Cancel"
              variant="outline"
              style={{ flex: 1, marginRight: spacing.sm }}
              onPress={() => setModalVisible(false)}
            />
            <Button
              title={
                createEventMutation.isPending ? 'Scheduling...' : 'Save Event'
              }
              style={{ flex: 1 }}
              isLoading={createEventMutation.isPending}
              disabled={createEventMutation.isPending}
              onPress={handleCreateEvent}
            />
          </View>
        }
      >
        <View style={styles.modalForm}>
          <View style={styles.modalDatePill}>
            <Calendar
              size={14}
              color={colors.primaryDark}
            />
            <Text style={styles.modalDateText}>
              {MONTH_NAMES[currentMonth]} {selectedDay}, {currentYear}
            </Text>
          </View>

          <Input
            label="Event Title *"
            placeholder="e.g. Injunction Hearing, Client Briefing"
            value={newEventTitle}
            onChangeText={setNewEventTitle}
          />
          <Input
            label="Time *"
            placeholder="e.g. 10:30 AM or 3:00 PM"
            value={newEventTime}
            onChangeText={setNewEventTime}
          />
          <Input
            label="Related Case Identifier"
            placeholder="e.g. #CV-2026-8942"
            value={relatedCase}
            onChangeText={setRelatedCase}
          />

          <Text style={styles.modalFieldLabel}>Event Classification</Text>
          <View style={styles.typeSelector}>
            {EVENT_TYPE_OPTIONS.map((opt) => {
              const active = newEventType === opt.key;
              const OptionIcon = opt.Icon;
              return (
                <TouchableOpacity
                  key={opt.key}
                  activeOpacity={0.78}
                  style={[styles.typeOption, active && styles.typeOptionActive]}
                  onPress={() => setNewEventType(opt.key)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <OptionIcon
                    size={15}
                    color={active ? '#FFFFFF' : colors.textSecondary}
                  />
                  <Text
                    style={[styles.typeText, active && styles.typeTextActive]}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </BottomSheet>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  shell: {
    width: '100%',
    paddingTop: spacing.xs,
  },
  tabletShell: {
    maxWidth: 760,
    alignSelf: 'center',
  },

  /* Centered Minimal Header (reference layout) */
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm + 2,
    marginBottom: spacing.sm,
  },
  topSideLeft: {
    minWidth: 64,
    alignItems: 'flex-start',
  },
  topSideRight: {
    minWidth: 64,
    alignItems: 'flex-end',
  },
  sidePlaceholder: {
    width: 38,
    height: 38,
  },
  topTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 18,
    lineHeight: 23,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    letterSpacing: -0.3,
  },
  todayChip: {
    paddingHorizontal: spacing.sm + 3,
    height: 32,
    borderRadius: radii.full,
    backgroundColor: '#F4F4F5',
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayChipText: {
    fontSize: 12,
    fontFamily: typography.fontSemiBold,
    color: colors.textPrimary,
  },
  topIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Reference Monochrome Calendar Card */
  calendarCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.base,
    paddingTop: spacing.lg,
    paddingBottom: spacing.base,
    marginBottom: spacing.lg,
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.05,
        shadowRadius: 20,
      },
      android: { elevation: 2 },
      default: {},
    }),
  },
  calendarCardCompact: {
    paddingHorizontal: spacing.sm + 2,
    paddingTop: spacing.md,
    borderRadius: 24,
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.sm,
    marginBottom: spacing.lg,
  },
  monthArrowBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: {
    fontSize: 17,
    lineHeight: 22,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    letterSpacing: -0.25,
  },
  weekdaysRow: {
    flexDirection: 'row',
    marginBottom: spacing.sm,
  },
  weekdayText: {
    width: '14.2857%',
    textAlign: 'center',
    fontSize: 12,
    lineHeight: 16,
    fontFamily: typography.fontMedium,
    color: '#9CA3AF',
    letterSpacing: 0.2,
  },
  calendarLoadingWrap: {
    minHeight: 220,
    justifyContent: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCellOuter: {
    width: '14.2857%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 5,
  },
  dayCircle: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  dayCircleSelected: {
    backgroundColor: colors.primaryDark,
    ...Platform.select({
      ios: {
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.22,
        shadowRadius: 8,
      },
      android: { elevation: 3 },
      default: {},
    }),
  },
  dayCircleToday: {
    backgroundColor: '#D4D4D8',
  },
  dayCircleHasEvents: {
    backgroundColor: '#F4F4F5',
  },
  dayText: {
    fontSize: 14,
    lineHeight: 18,
    fontFamily: typography.fontMedium,
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  dayTextOutside: {
    color: '#D4D4D8',
    fontFamily: typography.fontRegular,
  },
  dayTextToday: {
    color: '#18181B',
    fontFamily: typography.fontBold,
  },
  dayTextBold: {
    color: colors.textPrimary,
    fontFamily: typography.fontSemiBold,
  },
  dayTextSelected: {
    color: '#FFFFFF',
    fontFamily: typography.fontBold,
  },
  eventDot: {
    position: 'absolute',
    bottom: 5,
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  eventDotSelected: {
    backgroundColor: '#FFFFFF',
  },
  eventDotUrgent: {
    backgroundColor: '#DC2626',
  },
  eventDotDefault: {
    backgroundColor: colors.primaryDark,
  },

  /* Legend */
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    marginTop: spacing.md,
    marginBottom: spacing.md + 2,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendSwatch: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendSelected: {
    backgroundColor: colors.primaryDark,
  },
  legendToday: {
    backgroundColor: '#D4D4D8',
  },
  legendDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  legendLabel: {
    fontSize: 11,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
  },

  /* Signature Full-Width Pill Button */
  confirmPillBtn: {
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.primaryDark,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    ...Platform.select({
      ios: {
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.2,
        shadowRadius: 12,
      },
      android: { elevation: 3 },
      default: {},
    }),
  },
  confirmPillText: {
    fontSize: 14.5,
    lineHeight: 19,
    fontFamily: typography.fontSemiBold,
    color: '#FFFFFF',
    letterSpacing: 0.1,
  },

  /* Sections */
  sectionBlock: {
    marginBottom: spacing.lg,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginBottom: spacing.sm + 2,
    paddingHorizontal: 2,
    gap: spacing.sm,
  },
  sectionHeaderLeft: {
    flex: 1,
    minWidth: 0,
  },
  sectionKicker: {
    fontSize: 10,
    lineHeight: 13,
    fontFamily: typography.fontBold,
    color: colors.textTertiary,
    letterSpacing: 1,
    marginBottom: 2,
  },
  sectionTitle: {
    fontSize: 17,
    lineHeight: 22,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    letterSpacing: -0.3,
  },
  countBadge: {
    minWidth: 26,
    height: 24,
    paddingHorizontal: 8,
    borderRadius: radii.full,
    backgroundColor: '#F4F4F5',
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countBadgeText: {
    fontSize: 11.5,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  progressText: {
    fontSize: 12,
    fontFamily: typography.fontSemiBold,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },

  /* Grouped White Surface Cards */
  surfaceCard: {
    backgroundColor: colors.card,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.xs + 2,
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.035,
        shadowRadius: 10,
      },
      android: { elevation: 1 },
      default: {},
    }),
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },

  /* Timeline Event Rows */
  eventRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md - 1,
    gap: spacing.sm + 2,
  },
  timeCol: {
    width: 64,
    flexShrink: 0,
  },
  timeText: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: typography.fontSemiBold,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  timelineRail: {
    width: 3,
    alignSelf: 'stretch',
    minHeight: 30,
    borderRadius: 2,
    flexShrink: 0,
  },
  eventContent: {
    flex: 1,
    minWidth: 0,
  },
  eventTitle: {
    fontSize: 14,
    lineHeight: 19,
    fontFamily: typography.fontSemiBold,
    color: colors.textPrimary,
  },
  eventMeta: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
    marginTop: 2,
  },
  eventCaseLink: {
    fontSize: 11.5,
    lineHeight: 16,
    fontFamily: typography.fontMedium,
    color: colors.primaryDark,
    marginTop: 2,
  },
  eventTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  eventPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.full,
    flexShrink: 0,
  },
  eventPillDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  eventPillText: {
    fontSize: 10.5,
    lineHeight: 13,
    fontFamily: typography.fontSemiBold,
  },
  rowDeleteBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },

  /* Empty States */
  emptyBlock: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.lg + 2,
    gap: 4,
  },
  emptyCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F4F4F5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 14,
    fontFamily: typography.fontSemiBold,
    color: colors.textPrimary,
  },
  emptySub: {
    fontSize: 12.5,
    lineHeight: 18,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  emptyCompact: {
    paddingVertical: spacing.md + 2,
    alignItems: 'center',
  },

  /* Checklist */
  progressTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: '#F4F4F5',
    overflow: 'hidden',
    marginTop: spacing.sm + 2,
    marginBottom: spacing.xs,
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
    backgroundColor: colors.primaryDark,
  },
  taskComposer: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    borderRadius: radii.full,
    backgroundColor: '#F4F4F5',
    borderWidth: 1,
    borderColor: 'transparent',
    paddingLeft: spacing.md,
    paddingRight: 5,
    marginVertical: spacing.sm + 2,
    gap: spacing.xs,
  },
  taskComposerFocused: {
    backgroundColor: '#FFFFFF',
    borderColor: colors.primaryDark,
  },
  taskInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 13.5,
    fontFamily: typography.fontRegular,
    color: colors.textPrimary,
    paddingVertical: 0,
    ...(Platform.OS === 'web'
      ? ({ outlineStyle: 'none' } as object)
      : null),
  },
  taskAddBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskAddBtnDisabled: {
    opacity: 0.35,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm + 3,
    gap: spacing.xs,
  },
  checkTouch: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
  },
  checkCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: '#D4D4D8',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    flexShrink: 0,
  },
  checkCircleDone: {
    backgroundColor: colors.primaryDark,
    borderColor: colors.primaryDark,
  },
  checkText: {
    flex: 1,
    minWidth: 0,
    fontSize: 13.5,
    lineHeight: 19,
    fontFamily: typography.fontMedium,
    color: colors.textPrimary,
  },
  checkTextDone: {
    textDecorationLine: 'line-through',
    color: colors.textTertiary,
  },

  /* Bottom Sheet Modal */
  modalForm: {
    gap: spacing.sm,
    paddingBottom: spacing.lg,
  },
  modalDatePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 6,
    borderRadius: radii.full,
    backgroundColor: colors.lavenderSoft,
    marginBottom: spacing.xs,
  },
  modalDateText: {
    fontSize: 12.5,
    fontFamily: typography.fontSemiBold,
    color: colors.primaryDark,
    fontVariant: ['tabular-nums'],
  },
  modalFieldLabel: {
    fontSize: 13,
    fontFamily: typography.fontMedium,
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
  typeSelector: {
    flexDirection: 'row',
    gap: spacing.xs + 2,
    marginBottom: spacing.sm,
  },
  typeOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 40,
    borderRadius: radii.full,
    backgroundColor: '#F4F4F5',
    borderWidth: 1,
    borderColor: colors.border,
  },
  typeOptionActive: {
    backgroundColor: colors.primaryDark,
    borderColor: colors.primaryDark,
  },
  typeText: {
    fontSize: 12.5,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
  },
  typeTextActive: {
    color: '#FFFFFF',
    fontFamily: typography.fontSemiBold,
  },
  modalActions: {
    flexDirection: 'row',
    marginTop: spacing.xs,
  },
});
