import { casesService } from '@/services/cases.service';
import { clientsService } from '@/services/clients.service';
import { setMockCurrentUser, resetMockFirestore } from './setup';

describe('Phase 4A: Dynamic Dashboard Metrics & Real Calculations', () => {
  beforeEach(() => {
    resetMockFirestore();
    setMockCurrentUser({
      uid: 'advocate_dash_uid_101',
      email: 'dashboard.test@advocate.com',
      displayName: 'Advocate Dashboard User',
    });
    casesService.resetToDefault();
    clientsService.resetToDefault();
  });

  it('guarantees clean zeros for a new advocate account with no records', async () => {
    const metrics = await casesService.getDashboardMetrics();

    expect(metrics).toBeDefined();
    expect(metrics.activeCasesCount).toBe(0);
    expect(metrics.totalClientsCount).toBe(0);
    expect(metrics.upcomingHearingsCount).toBe(0);
    expect(metrics.todayCasesCount).toBe(0);
    expect(metrics.recentActivity.length).toBe(0);
    expect(metrics.upcomingHearings.length).toBe(0);
  });

  it('updates upcoming hearings dynamically when a new urgent case is registered', async () => {
    const initialMetrics = await casesService.getDashboardMetrics();
    expect(initialMetrics.upcomingHearingsCount).toBe(0);

    await casesService.createCase({
      number: '#WP-2024-9999',
      title: 'Supreme Court Constitutional Bench Petition',
      type: 'Constitutional',
      court: 'Supreme Court of India',
      judge: 'Chief Justice of India',
      hearing: 'Tomorrow',
      urgent: true,
      parties: { petitioner: 'Citizens Forum', respondent: 'Union of India' },
    });

    const updatedMetrics = await casesService.getDashboardMetrics();
    expect(updatedMetrics.upcomingHearingsCount).toBe(1);
    expect(updatedMetrics.activeCasesCount).toBe(1);
    expect(updatedMetrics.recentActivity.length).toBe(1);
    expect(updatedMetrics.recentActivity[0].text).toContain('#WP-2024-9999');
  });

  it('calculates total clients dynamically from real client records', async () => {
    await clientsService.createClient({
      firstName: 'Rajesh',
      lastName: 'Khanna',
      email: 'r.khanna@delhilaw.com',
      phone: '+91 99887 76655',
      clientType: 'corporate',
      status: 'Active',
    });

    const metrics = await casesService.getDashboardMetrics();
    expect(metrics.totalClientsCount).toBe(1);
  });

  it('counts only active cases with a hearing scheduled for today', async () => {
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    await casesService.createCase({
      number: '#TODAY-001', title: 'Today Hearing One', type: 'Civil', court: 'Court 1', judge: 'Judge A', hearing: today,
    });
    await casesService.createCase({
      number: '#TODAY-002', title: 'Today Hearing Two', type: 'Civil', court: 'Court 2', judge: 'Judge B', hearing: today,
    });
    await casesService.createCase({
      number: '#TODAY-CANCELLED', title: 'Cancelled Today Hearing', type: 'Civil', court: 'Court 3', judge: 'Judge C', hearing: today, status: 'canceled',
    });

    const metrics = await casesService.getDashboardMetrics();
    expect(metrics.todayCasesCount).toBe(2);
  });

  it('populates hearingTime, court, and judge on nextHearing and upcomingHearings', async () => {
    const d = new Date();
    const addDays = (n: number) => {
      const dt = new Date(d);
      dt.setDate(dt.getDate() + n);
      return dt.toISOString().split('T')[0];
    };
    const futureDate1 = addDays(5);
    const futureDate2 = addDays(10);

    await casesService.createCase({
      number: '#TIME-001',
      title: 'Company Law Tribunal Petition',
      type: 'Corporate',
      court: 'NCLT Bench III',
      judge: 'Hon. Member Technical',
      hearing: futureDate1,
      hearingTime: '11:45 AM',
      urgent: true,
    });

    await casesService.createCase({
      number: '#TIME-002',
      title: 'Commercial Appeal',
      type: 'Commercial',
      court: 'High Court Courtroom 2',
      judge: 'Hon. Justice Gupta',
      hearing: futureDate2,
      hearingTime: '02:15 PM',
    });

    const metrics = await casesService.getDashboardMetrics();
    expect(metrics.upcomingHearingsCount).toBe(2);

    // Nearest hearing is #TIME-001
    expect(metrics.nextHearing).toBeDefined();
    expect(metrics.nextHearing?.caseNumber).toBe('#TIME-001');
    expect(metrics.nextHearing?.court).toBe('NCLT Bench III');
    expect(metrics.nextHearing?.judge).toBe('Hon. Member Technical');
    expect(metrics.nextHearing?.hearingTime).toBe('11:45 AM');
    expect(metrics.nextHearing?.urgent).toBe(true);

    // Upcoming list
    expect(metrics.upcomingHearings.length).toBe(2);
    expect(metrics.upcomingHearings[0].caseNumber).toBe('#TIME-001');
    expect(metrics.upcomingHearings[0].time).toBe('11:45 AM');
    expect(metrics.upcomingHearings[1].caseNumber).toBe('#TIME-002');
    expect(metrics.upcomingHearings[1].time).toBe('02:15 PM');
  });

  it('excludes canceled, disposed, and past hearings from nextHearing and upcomingHearings', async () => {
    // 1. Canceled case
    await casesService.createCase({
      number: '#CANC-001',
      title: 'Withdrawn Suit',
      type: 'Civil',
      court: 'Court 1',
      judge: 'Judge A',
      hearing: '2026-11-20',
      hearingTime: '10:00 AM',
      status: 'canceled',
    });

    // 2. Past case
    await casesService.createCase({
      number: '#PAST-001',
      title: 'Old Matter 2021',
      type: 'Civil',
      court: 'Court 2',
      judge: 'Judge B',
      hearing: '2021-05-10',
      hearingTime: '10:00 AM',
    });

    // 3. Disposed case
    await casesService.createCase({
      number: '#DISP-001',
      title: 'Disposed Matter',
      type: 'Civil',
      court: 'Court 3',
      judge: 'Judge C',
      hearing: '2026-12-01',
      status: 'disposed',
    });

    const metrics = await casesService.getDashboardMetrics();
    expect(metrics.upcomingHearingsCount).toBe(0);
    expect(metrics.nextHearing).toBeNull();
    expect(metrics.upcomingHearings.length).toBe(0);
  });
});
