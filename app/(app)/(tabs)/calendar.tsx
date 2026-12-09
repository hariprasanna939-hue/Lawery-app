import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter, useFocusEffect } from 'expo-router';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  CheckSquare,
  Square,
  Plus,
  X,
  Calendar as CalendarIcon,
} from 'lucide-react-native';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppCard } from '@/components/ui/AppCard';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { LoadingState } from '@/components/ui/LoadingState';
import { calendarService } from '@/services/calendar.service';
import { CalendarEvent } from '@/types';
import { colors, spacing, typography, radii } from '@/theme';

const monthNames = [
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
];

export default function CalendarScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const today = new Date();

  useFocusEffect(
    useCallback(() => {
      queryClient.invalidateQueries({ queryKey: ['calendar-events'] });
      queryClient.invalidateQueries({ queryKey: ['calendar-agenda'] });
      queryClient.invalidateQueries({ queryKey: ['calendar-checklist'] });
    }, [queryClient])
  );
  const [currentYear, setCurrentYear] = useState(today.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(today.getMonth());
  const [selectedDay, setSelectedDay] = useState(today.getDate());
  const [modalVisible, setModalVisible] = useState(false);

  // New Event Form State
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventTime, setNewEventTime] = useState('');
  const [newEventType, setNewEventType] = useState<'hearing' | 'meeting' | 'deadline'>('hearing');
  const [relatedCase, setRelatedCase] = useState('');
  const [newTaskText, setNewTaskText] = useState('');

  const { data: eventsMap = {}, isLoading: eventsLoading } = useQuery({
    queryKey: ['calendar-events', currentYear, currentMonth],
    queryFn: () => calendarService.getEventsMap(),
  });

  const { data: agenda = [] } = useQuery({
    queryKey: ['calendar-agenda'],
    queryFn: () => calendarService.getAgenda(),
  });

  const { data: checklist = [] } = useQuery({
    queryKey: ['calendar-checklist'],
    queryFn: () => calendarService.getChecklist(),
  });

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
      Alert.alert('Event Removed', 'The calendar event has been removed from your docket.');
    },
  });

  const createEventMutation = useMutation({
    mutationFn: (newEvent: Omit<CalendarEvent, 'id'>) => calendarService.createEvent(newEvent),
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
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
    setSelectedDay(1);
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
    setSelectedDay(1);
  };

  const handleCreateEvent = () => {
    if (!newEventTitle.trim() || !newEventTime.trim()) {
      Alert.alert('Required Fields', 'Please enter event title and time.');
      return;
    }

    const monthStr = String(currentMonth + 1).padStart(2, '0');
    const dayStr = String(selectedDay).padStart(2, '0');
    const dateStr = `${currentYear}-${monthStr}-${dayStr}`;

    createEventMutation.mutate({
      title: newEventTitle.trim(),
      time: newEventTime.trim(),
      type: newEventType,
      date: dateStr,
      relatedCaseId: relatedCase,
    });
  };

  // Compute Calendar Grid
  const daysInMonth = calendarService.getDaysInMonth(currentYear, currentMonth);
  const firstDayOffset = calendarService.getFirstDayOffset(currentYear, currentMonth);

  const calendarCells: (number | null)[] = [];
  for (let i = 0; i < firstDayOffset; i++) {
    calendarCells.push(null);
  }
  for (let i = 1; i <= daysInMonth; i++) {
    calendarCells.push(i);
  }

  // Selected date ISO string for checking events
  const selectedDateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(
    selectedDay
  ).padStart(2, '0')}`;
  const dayEvents = eventsMap[selectedDateStr] || [];

  return (
    <ScreenContainer scrollable>
      <AppHeader
        title="Court Calendar"
        subtitle="Hearings, deadlines & daily agenda"
        rightAction={
          <Button
            title="New Event"
            size="sm"
            leftIcon={<Plus size={16} color={colors.primaryForeground} />}
            onPress={() => setModalVisible(true)}
          />
        }
      />

      {/* Month Navigator Card */}
      <AppCard variant="elevated">
        <View style={styles.calendarHeader}>
          <TouchableOpacity
            style={styles.navButton}
            onPress={handlePrevMonth}
            accessibilityLabel="Previous month"
          >
            <ChevronLeft size={20} color={colors.primary} />
          </TouchableOpacity>
          <Text style={styles.monthTitle}>
            {monthNames[currentMonth]} {currentYear}
          </Text>
          <TouchableOpacity
            style={styles.navButton}
            onPress={handleNextMonth}
            accessibilityLabel="Next month"
          >
            <ChevronRight size={20} color={colors.primary} />
          </TouchableOpacity>
        </View>

        {/* Days of Week Header */}
        <View style={styles.daysRow}>
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
            <Text key={d} style={styles.dayHeader}>
              {d}
            </Text>
          ))}
        </View>

        {/* Calendar Grid */}
        {eventsLoading ? (
          <LoadingState message="Loading calendar dates..." />
        ) : (
          <View style={styles.grid}>
            {calendarCells.map((day, idx) => {
              if (day === null) {
                return <View key={`empty-${idx}`} style={styles.dayCellEmpty} />;
              }

              const cellDateStr = `${currentYear}-${String(currentMonth + 1).padStart(
                2,
                '0'
              )}-${String(day).padStart(2, '0')}`;
              const hasEvents = !!eventsMap[cellDateStr] && eventsMap[cellDateStr].length > 0;
              const isSelected = day === selectedDay;

              return (
                <TouchableOpacity
                  key={`day-${day}`}
                  activeOpacity={0.7}
                  style={[
                    styles.dayCell,
                    isSelected && styles.dayCellSelected,
                    hasEvents && !isSelected && styles.dayCellWithEvents,
                  ]}
                  onPress={() => setSelectedDay(day)}
                  accessibilityLabel={`Day ${day}, ${hasEvents ? 'has events' : 'no events'}`}
                >
                  <Text
                    style={[
                      styles.dayText,
                      isSelected && styles.dayTextSelected,
                      hasEvents && !isSelected && styles.dayTextWithEvents,
                    ]}
                  >
                    {day}
                  </Text>
                  {hasEvents && (
                    <View
                      style={[
                        styles.eventDot,
                        isSelected && { backgroundColor: colors.white },
                      ]}
                    />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </AppCard>

      {/* Selected Day Agenda */}
      <AppCard
        title={`Docket for ${monthNames[currentMonth]} ${selectedDay}, ${currentYear}`}
        subtitle="Scheduled hearings, meetings, and filings"
      >
        {dayEvents.length > 0 ? (
          <View style={styles.agendaList}>
            {dayEvents.map((ev) => (
              <View key={ev.id} style={styles.agendaItem}>
                <View style={styles.agendaTimeBox}>
                  <Clock size={12} color={colors.textSecondary} />
                  <Text style={styles.agendaTime}>{ev.time}</Text>
                </View>
                <TouchableOpacity
                  activeOpacity={ev.caseId || ev.relatedCaseId ? 0.7 : 1}
                  onPress={() => {
                    const targetId = ev.caseId || ev.relatedCaseId;
                    if (targetId) {
                      router.push({
                        pathname: '/(app)/cases/[caseId]',
                        params: { caseId: targetId },
                      });
                    }
                  }}
                  style={styles.agendaMain}
                  accessibilityRole="button"
                  accessibilityLabel={`Event: ${ev.title}. Tap to open case.`}
                >
                  <Text style={styles.agendaTitle}>{ev.title}</Text>
                  {ev.court || ev.judge ? (
                    <Text style={styles.agendaDetails} numberOfLines={1}>
                      {[ev.court, ev.judge].filter(Boolean).join(' • ')}
                    </Text>
                  ) : ev.relatedCaseId ? (
                    <Text style={styles.agendaCase}>{ev.relatedCaseId}</Text>
                  ) : null}
                </TouchableOpacity>
                <StatusBadge
                  label={ev.type.toUpperCase()}
                  variant={
                    ev.type === 'hearing'
                      ? 'urgent'
                      : ev.type === 'deadline'
                      ? 'danger'
                      : 'neutral'
                  }
                  showDot={false}
                />
                {ev.id ? (
                  <TouchableOpacity
                    onPress={() => deleteEventMutation.mutate(ev.id!)}
                    style={{ padding: spacing.xs, marginLeft: spacing.xs }}
                    accessibilityLabel="Delete event"
                  >
                    <X size={14} color={colors.textTertiary} />
                  </TouchableOpacity>
                ) : null}
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.emptyDocket}>
            <CalendarIcon size={28} color={colors.textTertiary} />
            <Text style={styles.emptyDocketText}>
              No events scheduled for {monthNames[currentMonth]} {selectedDay}.
            </Text>
          </View>
        )}
      </AppCard>

      {/* Today's Master Agenda */}
      <AppCard title="Today's Court Proceedings" subtitle="Master hearing docket">
        <View style={styles.agendaList}>
          {agenda.map((item) => (
            <View key={item.time + item.title} style={styles.agendaItem}>
              <View style={styles.agendaTimeBox}>
                <Clock size={12} color={colors.textSecondary} />
                <Text style={styles.agendaTime}>{item.time}</Text>
              </View>
              <View style={styles.agendaMain}>
                <Text style={styles.agendaTitle}>{item.title}</Text>
                {item.case ? <Text style={styles.agendaCase}>{item.case}</Text> : null}
              </View>
              <StatusBadge
                label={item.type.toUpperCase()}
                variant={item.type === 'hearing' ? 'urgent' : 'neutral'}
                showDot={false}
              />
            </View>
          ))}
        </View>
      </AppCard>

      {/* Hearing Preparation Checklist */}
      <AppCard title="Pre-Hearing Checklist" subtitle="Track critical courtroom readiness">
        <View style={{ flexDirection: 'row', gap: spacing.xs, marginBottom: spacing.sm, alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Input
              placeholder="Add preparation task..."
              value={newTaskText}
              onChangeText={setNewTaskText}
              containerStyle={{ marginBottom: 0 }}
            />
          </View>
          <Button
            title="Add"
            size="md"
            isLoading={addTaskMutation.isPending}
            disabled={!newTaskText.trim() || addTaskMutation.isPending}
            onPress={() => addTaskMutation.mutate(newTaskText.trim())}
          />
        </View>
        <View style={styles.checklist}>
          {checklist.length === 0 ? (
            <Text style={{ fontSize: 13, color: colors.textSecondary, paddingVertical: spacing.xs }}>
              No preparation tasks pending. Add tasks above to track readiness.
            </Text>
          ) : (
            checklist.map((t) => (
              <View key={t.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <TouchableOpacity
                  activeOpacity={0.7}
                  style={[styles.checkItem, { flex: 1 }]}
                  onPress={() => toggleTaskMutation.mutate(t.id)}
                >
                  {t.done ? (
                    <CheckSquare size={18} color={colors.success} />
                  ) : (
                    <Square size={18} color={colors.textTertiary} />
                  )}
                  <Text style={[styles.checkText, t.done && styles.checkTextDone]}>
                    {t.task}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => deleteTaskMutation.mutate(t.id)}
                  style={{ padding: spacing.xs }}
                  accessibilityLabel="Delete task"
                >
                  <X size={14} color={colors.textTertiary} />
                </TouchableOpacity>
              </View>
            ))
          )}
        </View>
      </AppCard>

      {/* Bottom Sheet for New Event */}
      <BottomSheet
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        title="Add Calendar Event"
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
              title={createEventMutation.isPending ? 'Scheduling...' : 'Schedule Event'}
              style={{ flex: 1 }}
              isLoading={createEventMutation.isPending}
              disabled={createEventMutation.isPending}
              onPress={handleCreateEvent}
            />
          </View>
        }
      >
        <View style={styles.modalForm}>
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
            placeholder="e.g. #CV-2023-8942"
            value={relatedCase}
            onChangeText={setRelatedCase}
          />

          <Text style={styles.modalFieldLabel}>Event Classification</Text>
          <View style={styles.typeSelector}>
            {(['hearing', 'meeting', 'deadline'] as const).map((t) => (
              <TouchableOpacity
                key={t}
                style={[
                  styles.typeOption,
                  newEventType === t && styles.typeOptionActive,
                ]}
                onPress={() => setNewEventType(t)}
              >
                <Text
                  style={[
                    styles.typeText,
                    newEventType === t && styles.typeTextActive,
                  ]}
                >
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </BottomSheet>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  calendarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  monthTitle: {
    fontSize: 16,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
  },
  navButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  daysRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: spacing.xs,
    paddingBottom: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  dayHeader: {
    width: '14.28%',
    textAlign: 'center',
    fontSize: 11,
    fontFamily: typography.fontSemiBold,
    color: colors.textSecondary,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCellEmpty: {
    width: '14.28%',
    height: 40,
  },
  dayCell: {
    width: '14.28%',
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.sm,
    marginVertical: 2,
    position: 'relative',
  },
  dayCellSelected: {
    backgroundColor: colors.primary,
  },
  dayCellWithEvents: {
    backgroundColor: colors.surfaceSecondary,
  },
  dayText: {
    fontSize: 13,
    fontFamily: typography.fontMedium,
    color: colors.textPrimary,
  },
  dayTextSelected: {
    color: colors.white,
    fontFamily: typography.fontBold,
  },
  dayTextWithEvents: {
    fontFamily: typography.fontBold,
    color: colors.primary,
  },
  eventDot: {
    position: 'absolute',
    bottom: 4,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.primary,
  },
  agendaList: {
    gap: spacing.sm,
  },
  agendaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.sm + 2,
    backgroundColor: colors.background,
    borderRadius: radii.md,
  },
  agendaTimeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    width: 76,
    flexShrink: 0,
  },
  agendaTime: {
    fontSize: 11,
    color: colors.textSecondary,
    fontFamily: typography.fontMedium,
  },
  agendaMain: {
    flex: 1,
    minWidth: 0,
    marginRight: spacing.sm,
  },
  agendaTitle: {
    fontSize: 13,
    fontFamily: typography.fontSemiBold,
    color: colors.textPrimary,
  },
  agendaCase: {
    fontSize: 11,
    color: colors.primary,
    fontFamily: typography.fontMedium,
    marginTop: 2,
  },
  agendaDetails: {
    fontSize: 11,
    color: colors.textSecondary,
    fontFamily: typography.fontRegular,
    marginTop: 2,
  },
  emptyDocket: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.lg,
    gap: spacing.xs,
  },
  emptyDocketText: {
    fontSize: 12,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
  },
  checklist: {
    gap: spacing.sm,
  },
  checkItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.sm,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radii.md,
    gap: spacing.sm,
  },
  checkText: {
    flex: 1,
    fontSize: 13,
    fontFamily: typography.fontRegular,
    color: colors.textPrimary,
  },
  checkTextDone: {
    textDecorationLine: 'line-through',
    color: colors.textTertiary,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    padding: spacing.lg,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  modalTitle: {
    fontSize: 18,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
  },
  modalCloseBtn: {
    padding: spacing.xs,
  },
  modalForm: {
    gap: spacing.sm,
    paddingBottom: spacing.xl,
  },
  modalFieldLabel: {
    fontSize: 13,
    fontFamily: typography.fontMedium,
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
  typeSelector: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  typeOption: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  typeOptionActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  typeText: {
    fontSize: 12,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
  },
  typeTextActive: {
    color: colors.white,
    fontFamily: typography.fontBold,
  },
  modalActions: {
    flexDirection: 'row',
    marginTop: spacing.sm,
  },
});
