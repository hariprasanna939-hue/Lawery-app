import { casesService } from '@/services/cases.service';
import { calendarService } from '@/services/calendar.service';
import { setMockCurrentUser, resetMockFirestore } from './setup';

describe('Phase 4B: Case Management Service & Validation', () => {
  beforeEach(() => {
    resetMockFirestore();
    setMockCurrentUser({
      uid: 'test_advocate_uid_101',
      email: 'vikram.mehta@lawfirm.com',
      displayName: 'Advocate Vikram Mehta',
    });
    casesService.resetToDefault();
  });

  it('starts with an empty case list for clean advocate accounts', async () => {
    const list = await casesService.getCases();
    expect(list.length).toBe(0);
  });

  it('creates and filters high priority / urgent proceedings accurately', async () => {
    await casesService.createCase({
      number: '#IP-2023-5509',
      title: 'TechSoft Patent Dispute',
      type: 'Intellectual Property',
      court: 'Federal Court, Southern',
      judge: 'Hon. Richard S.',
      hearing: 'Today',
      urgent: true,
      priority: 'Urgent',
    });

    await casesService.createCase({
      number: '#CV-2023-8942',
      title: 'Estate vs. Global Corp',
      type: 'Civil Litigation',
      court: 'Superior Court, Div 4',
      judge: 'Hon. Maria G.',
      hearing: 'Oct 24, 2023',
      priority: 'Regular',
    });

    const highPriority = await casesService.getCases('high_priority');
    expect(highPriority.length).toBe(1);
    expect(highPriority[0].number).toBe('#IP-2023-5509');
  });

  it('creates a new case matter with computed judge initials and full ownership fields', async () => {
    const created = await casesService.createCase({
      number: '#HC-2024-001',
      title: 'Apex Infra vs. State Govt',
      type: 'Arbitration',
      court: 'High Court of Delhi',
      judge: 'Hon. Sanjay Kishan Kaul',
      hearing: 'Dec 10, 2024',
      parties: { petitioner: 'Apex Infra', respondent: 'State Govt' },
    });

    expect(created.id).toBeDefined();
    expect(created.judgeInit).toBe('HSKK');
    expect(created.userId).toBe('test_advocate_uid_101');

    const found = await casesService.getCaseById('#HC-2024-001');
    expect(found).toBeDefined();
    expect(found?.title).toBe('Apex Infra vs. State Govt');
  });

  it('rejects creation when the user is signed out / unauthenticated', async () => {
    setMockCurrentUser(null);

    await expect(
      casesService.createCase({
        number: '#AUTH-001',
        title: 'Unauthorized Case',
        type: 'Criminal',
        court: 'Sessions Court',
        judge: 'Hon. Magistrate',
        hearing: 'Next week',
      })
    ).rejects.toThrow('You must be signed in to create a case.');
  });

  it('rejects creation when required fields are missing', async () => {
    await expect(
      casesService.createCase({
        number: '',
        title: 'Missing Number',
        type: 'Civil',
        court: '',
        judge: 'Judge A',
        hearing: 'Tomorrow',
      })
    ).rejects.toThrow('Case number, title, type, and court are required.');
  });

  it('prevents duplicate case submissions with identical numbers', async () => {
    await casesService.createCase({
      number: '#DUP-2024-001',
      title: 'First Matter',
      type: 'Civil',
      court: 'Court 1',
      judge: 'Judge A',
      hearing: 'Tomorrow',
    });

    await expect(
      casesService.createCase({
        number: '#DUP-2024-001',
        title: 'Duplicate Attempt',
        type: 'Civil',
        court: 'Court 1',
        judge: 'Judge B',
        hearing: 'Next week',
      })
    ).rejects.toThrow('A case with number #DUP-2024-001 already exists in your portfolio.');
  });

  it('prevents another unauthorized user from accessing private cases', async () => {
    await casesService.createCase({
      number: '#PRIV-2024-001',
      title: 'Confidential Patent Matter',
      type: 'IP',
      court: 'High Court',
      judge: 'Hon. Justice Roy',
      hearing: 'Friday',
    });

    // Clear session cache and switch user to another advocate
    casesService.clearCache();
    setMockCurrentUser({
      uid: 'unauthorized_advocate_uid_999',
      email: 'intruder@otherfirm.com',
      displayName: 'Other Advocate',
    });

    const unauthorizedLookup = await casesService.getCaseById('#PRIV-2024-001');
    expect(unauthorizedLookup).toBeUndefined();

    const otherUserCases = await casesService.getCases();
    expect(otherUserCases.length).toBe(0);
  });

  it('calculates the next upcoming hearing accurately on dashboard metrics', async () => {
    // Empty state test
    const emptyMetrics = await casesService.getDashboardMetrics();
    expect(emptyMetrics.nextHearing).toBeNull();

    // Create a future hearing case
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const tomorrowStr = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;

    await casesService.createCase({
      number: '#NEXT-2024-001',
      title: 'Upcoming Bail Hearing',
      type: 'Criminal',
      court: 'High Court',
      judge: 'Hon. Justice Verma',
      hearing: tomorrowStr,
      urgent: true,
    });

    const metrics = await casesService.getDashboardMetrics();
    expect(metrics.nextHearing).toBeDefined();
    expect(metrics.nextHearing?.caseNumber).toBe('#NEXT-2024-001');
    expect(metrics.nextHearing?.caseTitle).toBe('Upcoming Bail Hearing');
    expect(metrics.nextHearing?.daysUntil).toBe(1);
  });

  it('automatically synchronizes hearing dates to calendar and updates on case edit/removal', async () => {
    const d = new Date();
    const addDays = (days: number) => {
      const target = new Date(d);
      target.setDate(target.getDate() + days);
      return target.toISOString().split('T')[0];
    };

    const futureDate = addDays(10);

    // 1. Create case with future hearing
    const created = await casesService.createCase({
      number: '#SYNC-001',
      title: 'Commercial Dispute',
      type: 'Commercial',
      court: 'High Court',
      judge: 'Hon. Justice Mehta',
      hearing: futureDate,
    });

    // Verify calendar events contains the auto-synced event with caseId
    const events = await calendarService.getEvents(futureDate);
    expect(events.length).toBe(1);
    expect(events[0].caseId).toBe(created.id);
    expect(events[0].relatedCaseId).toBe('#SYNC-001');

    // 2. Create another case with an earlier upcoming hearing
    const earlierDate = addDays(3);
    await casesService.createCase({
      number: '#SYNC-002',
      title: 'Urgent Injunction',
      type: 'Civil',
      court: 'District Court',
      judge: 'Hon. Justice Sharma',
      hearing: earlierDate,
      urgent: true,
    });

    const metricsAfterEarlier = await casesService.getDashboardMetrics();
    expect(metricsAfterEarlier.nextHearing?.caseNumber).toBe('#SYNC-002');

    // 3. Edit hearing date of the first case
    const updatedDate = addDays(15);
    await casesService.updateCase(created.id, {
      hearing: updatedDate,
    });

    const oldEvents = await calendarService.getEvents(futureDate);
    expect(oldEvents.length).toBe(0); // old date event cleaned up

    const newEvents = await calendarService.getEvents(updatedDate);
    expect(newEvents.length).toBe(1); // new date event updated
    expect(newEvents[0].caseId).toBe(created.id);

    // 4. Remove hearing date from the first case
    await casesService.updateCase(created.id, {
      hearing: '',
    });

    const clearedEvents = await calendarService.getEvents(updatedDate);
    expect(clearedEvents.length).toBe(0); // event removed when hearing cleared

    // 5. Test case with no hearing date
    const noHearingCase = await casesService.createCase({
      number: '#NO-HEARING-001',
      title: 'Drafting Phase Proceeding',
      type: 'Arbitration',
      court: 'Chambers',
      judge: 'Arbitrator',
      hearing: '',
    });
    expect(noHearingCase.id).toBeDefined();

    // 6. Test past hearing dates are excluded from upcoming calculation
    await casesService.createCase({
      number: '#PAST-001',
      title: 'Old Hearing from 2020',
      type: 'Civil',
      court: 'Court 1',
      judge: 'Judge X',
      hearing: '2020-01-01',
    });

    const finalMetrics = await casesService.getDashboardMetrics();
    // Only #SYNC-002 is upcoming
    expect(finalMetrics.upcomingHearingsCount).toBe(1);
    expect(finalMetrics.nextHearing?.caseNumber).toBe('#SYNC-002');
  });

  it('reschedules a hearing with date, time, and private personal notes, and syncs to calendar', async () => {
    const futureDate = '2027-02-15';

    // 1. Create a proceeding
    const created = await casesService.createCase({
      number: '#RESCHED-001',
      title: 'State vs. Apex Infrastructure Ltd.',
      type: 'Criminal Appeal',
      court: 'High Court of Delhi, Courtroom 4',
      judge: 'Hon. Justice R. F. Nariman',
      hearing: '2027-01-10',
      hearingTime: '10:00 AM',
    });

    expect(created.id).toBeDefined();

    // 2. Reschedule with new date, iPhone wheel-style time, and confidential notes
    const privateNotes = 'Argue maintainability under Section 34. Bring original inspection records from Delhi Jal Board.';
    const updated = await casesService.updateCase(created.id, {
      hearing: futureDate,
      hearingTime: '02:30 PM',
      urgent: true,
      personalNotes: privateNotes,
    });

    expect(updated.hearing).toBe(futureDate);
    expect(updated.hearingTime).toBe('02:30 PM');
    expect(updated.urgent).toBe(true);
    expect(updated.personalNotes).toBe(privateNotes);

    // 3. Verify calendar sync received the updated time and notes without duplicates
    const calendarEvents = await calendarService.getEvents(futureDate);
    expect(calendarEvents.length).toBe(1);
    expect(calendarEvents[0].caseId).toBe(created.id);
    expect(calendarEvents[0].time).toBe('02:30 PM');
    expect(calendarEvents[0].personalNotes).toBe(privateNotes);
    expect(calendarEvents[0].notes).toContain(privateNotes);

    // 4. Verify notes are preserved on subsequent case updates
    const refreshed = await casesService.getCaseById(created.id);
    expect(refreshed?.personalNotes).toBe(privateNotes);
  });
});
