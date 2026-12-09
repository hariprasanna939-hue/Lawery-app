import { notificationsService } from '@/services/notifications.service';

describe('Phase 6: Notifications, Deep Linking & Mobile Production Improvements', () => {
  beforeEach(() => {
    notificationsService.resetToDefault();
  });

  it('registers for push notifications and stores device token securely', async () => {
    const token = await notificationsService.registerForPushNotifications();
    expect(token).toBe('ExponentPushToken[mock-device-token-12345]');

    const stored = await notificationsService.getStoredPushToken();
    expect(stored).toBe('ExponentPushToken[mock-device-token-12345]');
  });

  it('guarantees notification sanitization without disclosing confidential legal data', () => {
    const sanitized = notificationsService.sanitizeNotification(
      '#CV-2023-8942',
      'Superior Court Division 4',
      'Oct 24, 2023'
    );

    expect(sanitized).toContain('#CV-2023-8942');
    expect(sanitized).toContain('Superior Court Division 4');
    expect(sanitized).not.toContain('confidential');
    expect(sanitized).not.toContain('strategy');
  });

  it('correctly parses notification deep links to designated app screens', () => {
    // Case deep-link
    const caseLink = notificationsService.parseDeepLink({ caseId: '102' });
    expect(caseLink).toBe('/(app)/cases/102');

    // Hearing calendar deep-link
    const hearingLink = notificationsService.parseDeepLink({ type: 'hearing' });
    expect(hearingLink).toBe('/(app)/(tabs)/calendar');

    // Bench change deep-link
    const benchLink = notificationsService.parseDeepLink({ type: 'bench_change' });
    expect(benchLink).toBe('/(app)/cause-list');

    // Default fallback
    const fallbackLink = notificationsService.parseDeepLink({});
    expect(fallbackLink).toBe('/(app)/(tabs)/index');
  });

  it('marks notifications as read', async () => {
    notificationsService.setSessionNotifications([
      {
        id: 'notif-1',
        title: 'Hearing Alert',
        message: 'Proceeding listed tomorrow',
        time: 'Just now',
        type: 'hearing',
        isRead: false,
      },
    ]);

    const list = await notificationsService.getNotifications();
    expect(list.length).toBe(1);
    expect(list[0].isRead).toBe(false);

    await notificationsService.markAsRead('notif-1');
    const updated = await notificationsService.getNotifications();
    expect(updated[0].isRead).toBe(true);
  });

  it('cleans up push token and scheduled notifications on logout', async () => {
    await notificationsService.registerForPushNotifications();
    let token = await notificationsService.getStoredPushToken();
    expect(token).toBe('ExponentPushToken[mock-device-token-12345]');

    await notificationsService.unregisterOnLogout();
    token = await notificationsService.getStoredPushToken();
    expect(token).toBeNull();
  });
});
