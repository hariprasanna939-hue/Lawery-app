import {
  hearingRemindersService,
  parseHearingDateTime,
  DEFAULT_REMINDER_PREFERENCES,
} from '@/services/hearingReminders.service';
import { casesService } from '@/services/cases.service';
import {
  resetMockFirestore,
  setMockCurrentUser,
  getMockScheduledNotifications,
  clearMockScheduledNotifications,
  setMockNotificationPermission,
  triggerMockNotificationResponse,
} from './setup';
import { CaseRecord } from '@/types';

describe('Hearing Reminder Notifications System', () => {
  beforeEach(() => {
    resetMockFirestore();
    clearMockScheduledNotifications();
    setMockNotificationPermission('granted');
    setMockCurrentUser({
      uid: 'advocate_test_uid_777',
      email: 'counsel.verma@highcourt.org',
      displayName: 'Advocate Verma',
    });
    casesService.resetToDefault();
  });

  describe('1. DateTime & Trigger Computation', () => {
    it('parses hearing dates and 12-hour/24-hour times accurately', () => {
      const dt1 = parseHearingDateTime('2026-11-20', '10:30 AM');
      expect(dt1).not.toBeNull();
      expect(dt1?.getFullYear()).toBe(2026);
      expect(dt1?.getMonth()).toBe(10); // Nov is 10
      expect(dt1?.getDate()).toBe(20);
      expect(dt1?.getHours()).toBe(10);
      expect(dt1?.getMinutes()).toBe(30);

      const dt2 = parseHearingDateTime('2026-12-05', '02:45 PM');
      expect(dt2?.getHours()).toBe(14);
      expect(dt2?.getMinutes()).toBe(45);

      const dt3 = parseHearingDateTime('2026-11-20');
      // Default to 10:00 AM
      expect(dt3?.getHours()).toBe(10);
      expect(dt3?.getMinutes()).toBe(0);

      const dt4 = parseHearingDateTime('invalid-date');
      expect(dt4).toBeNull();
    });

    it('computes 1-day, 2-hour, and 30-minute triggers for future hearings', () => {
      // Create a hearing 3 days in future from "now"
      const now = new Date(2026, 10, 10, 9, 0, 0); // Nov 10, 2026 at 9:00 AM
      const caseItem: CaseRecord = {
        id: 'case_101',
        number: '#CR-2026-101',
        title: 'State vs Raman',
        type: 'Criminal',
        court: 'High Court, Hall 3',
        judge: 'Hon. Justice Roy',
        judgeInit: 'JR',
        hearing: '2026-11-13',
        hearingTime: '10:00 AM',
      };

      const triggers = hearingRemindersService.computeReminderTriggers(
        caseItem,
        DEFAULT_REMINDER_PREFERENCES,
        now
      );

      expect(triggers.length).toBe(3);
      expect(triggers[0].type).toBe('1day');
      expect(triggers[0].body).toContain('#CR-2026-101');
      expect(triggers[0].body).toContain('tomorrow at 10:00 AM');

      expect(triggers[1].type).toBe('2hours');
      expect(triggers[1].body).toContain('in 2 hours');

      expect(triggers[2].type).toBe('30mins');
      expect(triggers[2].body).toContain('in 30 minutes');
    });

    it('excludes past reminder times when hearing is close', () => {
      // Hearing is in 1 hour from "now"
      const now = new Date(2026, 10, 10, 9, 0, 0);
      const caseItem: CaseRecord = {
        id: 'case_urgent',
        number: '#URG-001',
        title: 'Emergency Injunction',
        type: 'Civil',
        court: 'Court 1',
        judge: 'Judge A',
        judgeInit: 'JA',
        hearing: '2026-11-10',
        hearingTime: '10:00 AM', // 1 hour away
      };

      const triggers = hearingRemindersService.computeReminderTriggers(
        caseItem,
        DEFAULT_REMINDER_PREFERENCES,
        now
      );

      // 1 day before is in past (-23h), 2 hours before is in past (-1h).
      // Only 30 minutes before (at 9:30 AM) is in future!
      expect(triggers.length).toBe(1);
      expect(triggers[0].type).toBe('30mins');
    });

    it('does not compute any triggers for past hearings', () => {
      const now = new Date(2026, 10, 20, 12, 0, 0);
      const caseItem: CaseRecord = {
        id: 'case_past',
        number: '#PAST-111',
        title: 'Historical Hearing',
        type: 'Civil',
        court: 'Court 1',
        judge: 'Judge X',
        judgeInit: 'JX',
        hearing: '2026-10-10',
        hearingTime: '10:00 AM',
      };

      const triggers = hearingRemindersService.computeReminderTriggers(
        caseItem,
        DEFAULT_REMINDER_PREFERENCES,
        now
      );
      expect(triggers.length).toBe(0);
    });

    it('handles date-only hearings gracefully without inventing artificial time in notification text', () => {
      const now = new Date(2026, 10, 10, 9, 0, 0);
      const caseItem: CaseRecord = {
        id: 'case_date_only',
        number: '#DATE-ONLY-01',
        title: 'Drafting Hearing',
        type: 'Civil',
        court: 'District Court',
        judge: 'Hon. Judge Sharma',
        judgeInit: 'JS',
        hearing: '2026-11-15',
        // hearingTime is omitted / empty
      };

      const triggers = hearingRemindersService.computeReminderTriggers(
        caseItem,
        DEFAULT_REMINDER_PREFERENCES,
        now
      );

      // Only 1day reminder is scheduled; 2hours and 30mins require an explicit time
      expect(triggers.length).toBe(1);
      expect(triggers[0].type).toBe('1day');
      expect(triggers[0].body).toBe('Your hearing for #DATE-ONLY-01 is scheduled for tomorrow before District Court.');
    });

    it('respects user reminder preferences toggles', () => {
      const now = new Date(2026, 10, 10, 9, 0, 0);
      const caseItem: CaseRecord = {
        id: 'case_pref',
        number: '#PREF-001',
        title: 'Arbitration',
        type: 'Commercial',
        court: 'Chambers',
        judge: 'Arbitrator',
        judgeInit: 'AB',
        hearing: '2026-11-15',
        hearingTime: '11:00 AM',
      };

      // Disable 30mins and 2hours
      const customPrefs = {
        masterEnabled: true,
        oneDayBefore: true,
        twoHoursBefore: false,
        thirtyMinutesBefore: false,
      };

      const triggers = hearingRemindersService.computeReminderTriggers(caseItem, customPrefs, now);
      expect(triggers.length).toBe(1);
      expect(triggers[0].type).toBe('1day');

      // Master disabled
      const masterDisabled = {
        ...customPrefs,
        masterEnabled: false,
      };
      const disabledTriggers = hearingRemindersService.computeReminderTriggers(
        caseItem,
        masterDisabled,
        now
      );
      expect(disabledTriggers.length).toBe(0);
    });
  });

  describe('2. Scheduling & Duplicate Prevention', () => {
    const getFutureIso = (daysAhead: number = 7) => {
      const d = new Date();
      d.setDate(d.getDate() + daysAhead);
      return d.toISOString().split('T')[0];
    };

    it('schedules notifications in expo-notifications and prevents duplicates on repeated save', async () => {
      const futureDate = getFutureIso(5);
      const caseItem: CaseRecord = {
        id: 'case_sched_1',
        userId: 'advocate_test_uid_777',
        number: '#NOTIF-001',
        title: 'Trademark Infringement',
        type: 'Commercial',
        court: 'Commercial Court 2',
        judge: 'Hon. Justice Rao',
        judgeInit: 'JR',
        hearing: futureDate,
        hearingTime: '10:30 AM',
      };

      const firstScheduled = await hearingRemindersService.scheduleHearingReminders(caseItem);
      expect(firstScheduled.length).toBeGreaterThan(0);

      const scheduledInStore = getMockScheduledNotifications();
      expect(scheduledInStore.length).toBe(firstScheduled.length);
      expect(scheduledInStore[0].content.data.caseId).toBe('case_sched_1');

      // Calling schedule again for the same case must cancel previous and not create duplicates
      const secondScheduled = await hearingRemindersService.scheduleHearingReminders(caseItem);
      const finalInStore = getMockScheduledNotifications();
      expect(finalInStore.length).toBe(secondScheduled.length);
    });

    it('cancels reminders cleanly when hearing is removed or canceled', async () => {
      const caseItem: CaseRecord = {
        id: 'case_sched_cancel',
        userId: 'advocate_test_uid_777',
        number: '#NOTIF-002',
        title: 'Contract Dispute',
        type: 'Civil',
        court: 'District Court',
        judge: 'Judge K',
        judgeInit: 'JK',
        hearing: getFutureIso(6),
        hearingTime: '10:00 AM',
      };

      await hearingRemindersService.scheduleHearingReminders(caseItem);
      expect(getMockScheduledNotifications().length).toBeGreaterThan(0);

      // Cancel
      await hearingRemindersService.cancelHearingReminders(caseItem.id);
      expect(getMockScheduledNotifications().length).toBe(0);
    });

    it('handles permission denial gracefully without throwing errors', async () => {
      setMockNotificationPermission('denied');

      const caseItem: CaseRecord = {
        id: 'case_denied',
        number: '#DENIED-001',
        title: 'Partition Suit',
        type: 'Civil',
        court: 'Civil Court',
        judge: 'Judge M',
        judgeInit: 'JM',
        hearing: getFutureIso(7),
      };

      // Must not throw error
      const ids = await hearingRemindersService.scheduleHearingReminders(caseItem);
      expect(ids.length).toBe(0);
      expect(getMockScheduledNotifications().length).toBe(0);
    });
  });

  describe('3. Integration with Case Lifecycle', () => {
    const getFutureIso = (daysAhead: number = 7) => {
      const d = new Date();
      d.setDate(d.getDate() + daysAhead);
      return d.toISOString().split('T')[0];
    };

    it('automatically schedules reminders on case creation', async () => {
      const created = await casesService.createCase({
        number: '#AUTO-001',
        title: 'Constitutional Writ',
        type: 'Constitutional',
        court: 'High Court',
        judge: 'Chief Justice',
        hearing: getFutureIso(5),
        hearingTime: '10:30 AM',
      });

      const notifications = getMockScheduledNotifications();
      const caseNotifs = notifications.filter((n) => n.content.data?.caseId === created.id);
      expect(caseNotifs.length).toBeGreaterThan(0);
      expect(caseNotifs[0].content.title).toBe('Upcoming Court Hearing');
    });

    it('reschedules reminders when case hearing date or time is modified', async () => {
      const created = await casesService.createCase({
        number: '#AUTO-002',
        title: 'Tax Appeal',
        type: 'Tax',
        court: 'Tribunal',
        judge: 'Member S',
        hearing: getFutureIso(5),
        hearingTime: '10:00 AM',
      });

      const initialCount = getMockScheduledNotifications().length;
      expect(initialCount).toBeGreaterThan(0);

      // Update to a new hearing date
      await casesService.updateCase(created.id, {
        hearing: getFutureIso(8),
        hearingTime: '02:00 PM',
      });

      const updatedNotifs = getMockScheduledNotifications().filter(
        (n) => n.content.data?.caseId === created.id
      );
      expect(updatedNotifs.length).toBeGreaterThan(0);
      expect(updatedNotifs[0].content.body).toContain('02:00 PM');
    });

    it('cancels reminders when case is deleted', async () => {
      const created = await casesService.createCase({
        number: '#AUTO-003',
        title: 'Bail Petition',
        type: 'Criminal',
        court: 'Sessions Court',
        judge: 'Sessions Judge',
        hearing: getFutureIso(5),
      });

      expect(getMockScheduledNotifications().length).toBeGreaterThan(0);

      // Delete case
      await casesService.deleteCase(created.id);

      const remaining = getMockScheduledNotifications().filter(
        (n) => n.content.data?.caseId === created.id
      );
      expect(remaining.length).toBe(0);
    });
  });

  describe('4. Navigation on Notification Tap', () => {
    it('navigates to case details route when a hearing reminder is tapped', () => {
      const mockNavigate = jest.fn();
      const cleanup = hearingRemindersService.setupNotificationNavigation(mockNavigate);

      triggerMockNotificationResponse({
        notification: {
          request: {
            content: {
              data: {
                caseId: 'case_target_999',
                type: 'hearing_reminder',
              },
            },
          },
        },
      });

      expect(mockNavigate).toHaveBeenCalledWith('/(app)/cases/case_target_999');
      cleanup();
    });
  });
});
