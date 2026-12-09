import { calendarService } from '@/services/calendar.service';
import { causeListService } from '@/services/causelist.service';
import { casesService } from '@/services/cases.service';
import { parseHearingDateToIso } from '@/utils/date';
import { setMockCurrentUser, resetMockFirestore } from './setup';

describe('Phase 4D: Court Calendar & Cause List Automation', () => {
  beforeEach(() => {
    resetMockFirestore();
    setMockCurrentUser({
      uid: 'advocate_test_user_777',
      email: 'calendar.test@advocate.com',
      displayName: 'Advocate Test User',
    });
    calendarService.resetToDefault();
    causeListService.resetToDefault();
    casesService.resetToDefault();
  });

  it('correctly calculates days in month and leap years', () => {
    expect(calendarService.getDaysInMonth(2023, 9)).toBe(31);
    expect(calendarService.getDaysInMonth(2023, 1)).toBe(28);
    expect(calendarService.getDaysInMonth(2024, 1)).toBe(29);
  });

  it('calculates first day offset for accurate calendar rendering', () => {
    expect(calendarService.getFirstDayOffset(2023, 9)).toBe(0);
    expect(calendarService.getFirstDayOffset(2023, 10)).toBe(3);
  });

  it('maps legacy month/day case dates to the next real local calendar day', () => {
    const referenceDate = new Date(2026, 9, 27); // 27 Oct 2026
    expect(parseHearingDateToIso('Nov 20', referenceDate)).toBe('2026-11-20');
    expect(parseHearingDateToIso('18 Nov', referenceDate)).toBe('2026-11-18');
    expect(parseHearingDateToIso('Jan 10', referenceDate)).toBe('2027-01-10');
  });

  it('groups created calendar events by date correctly', async () => {
    await calendarService.createEvent({
      title: 'Hearing 1',
      type: 'hearing',
      date: '2026-11-10',
      time: '10:00 AM',
    });
    await calendarService.createEvent({
      title: 'Hearing 2',
      type: 'deadline',
      date: '2026-11-10',
      time: '04:00 PM',
    });

    const map = await calendarService.getEventsMap();
    expect(map['2026-11-10']).toBeDefined();
    expect(map['2026-11-10'].length).toBe(2);
  });

  it('schedules a new calendar event and validates fields', async () => {
    const newEvent = await calendarService.createEvent({
      title: 'Bail Hearing - State vs. Davidson',
      type: 'hearing',
      date: '2026-10-26',
      time: '11:00 AM',
      relatedCaseId: '#CR-2023-1102',
    });

    expect(newEvent.id).toBeDefined();

    const eventsOnDay = await calendarService.getEvents('2026-10-26');
    expect(eventsOnDay.some((e) => e.title.includes('Bail Hearing'))).toBe(true);
  });

  it('automatically maps case hearing dates into calendar as single source of truth', async () => {
    const sharedDate = '2026-12-15';

    // 1. Create two cases with hearings on the exact same date
    const caseA = await casesService.createCase({
      number: '#HC-2026-001',
      title: 'Alpha Corp vs. State',
      type: 'Constitutional',
      court: 'High Court Courtroom 3',
      judge: 'Hon. Justice Verma',
      hearing: sharedDate,
      hearingTime: '10:30 AM',
    });

    const caseB = await casesService.createCase({
      number: '#HC-2026-002',
      title: 'Beta Industries Injunction',
      type: 'Commercial',
      court: 'High Court Courtroom 7',
      judge: 'Hon. Justice Roy',
      hearing: sharedDate,
      hearingTime: '02:30 PM',
    });

    // 2. Fetch events for that day
    const dayEvents = await calendarService.getEvents(sharedDate);
    expect(dayEvents.length).toBe(2);

    const eventA = dayEvents.find((e) => e.caseNumber === '#HC-2026-001' || e.relatedCaseId === '#HC-2026-001');
    const eventB = dayEvents.find((e) => e.caseNumber === '#HC-2026-002' || e.relatedCaseId === '#HC-2026-002');

    expect(eventA).toBeDefined();
    expect(eventA?.time).toBe('10:30 AM');
    expect(eventA?.court).toBe('High Court Courtroom 3');
    expect(eventA?.caseId).toBe(caseA.id);

    expect(eventB).toBeDefined();
    expect(eventB?.time).toBe('02:30 PM');
    expect(eventB?.court).toBe('High Court Courtroom 7');
    expect(eventB?.caseId).toBe(caseB.id);

    // 3. Verify getEventsMap() groups both hearings under sharedDate
    const map = await calendarService.getEventsMap();
    expect(map[sharedDate]).toBeDefined();
    expect(map[sharedDate].length).toBe(2);

    // 4. Reschedule Case A to a new date
    const rescheduledDate = '2026-12-20';
    await casesService.updateCase(caseA.id, {
      hearing: rescheduledDate,
      hearingTime: '11:15 AM',
    });

    const updatedSharedDayEvents = await calendarService.getEvents(sharedDate);
    expect(updatedSharedDayEvents.length).toBe(1);
    expect(updatedSharedDayEvents[0].caseNumber).toBe('#HC-2026-002');

    const rescheduledDayEvents = await calendarService.getEvents(rescheduledDate);
    expect(rescheduledDayEvents.length).toBe(1);
    expect(rescheduledDayEvents[0].caseNumber).toBe('#HC-2026-001');
    expect(rescheduledDayEvents[0].time).toBe('11:15 AM');

    // 5. Cancel Case B: verify it is removed from calendar
    await casesService.updateCase(caseB.id, {
      status: 'canceled',
    });

    const afterCancelEvents = await calendarService.getEvents(sharedDate);
    expect(afterCancelEvents.length).toBe(0);
  });

  it('adds and toggles preparation checklist item completion state', async () => {
    const task = await calendarService.addTask('Print Exhibits A-F');
    expect(task.done).toBe(false);

    const toggled = await calendarService.toggleTask(task.id);
    expect(toggled.done).toBe(true);
  });

  it('starts with clean empty cause list and updates when synchronized', async () => {
    const all = await causeListService.getListings();
    expect(all.length).toBe(0);

    const syncResult = await causeListService.syncNow();
    expect(syncResult.matchesCount).toBe(0);
    expect(syncResult.lastSyncTime).toBeTruthy();
  });
});
