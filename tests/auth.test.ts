import { authService, AuthError } from '@/services/auth.service';

describe('Secure Authentication Service', () => {
  beforeEach(async () => {
    await authService.clearSession();
  });

  afterAll(async () => {
    await authService.clearSession();
  });

  it('authenticates counsel with valid email credentials and persists session', async () => {
    const session = await authService.loginWithEmail('vikram.mehta@lawfirm.com', 'validPassword123');
    expect(session).toBeDefined();
    expect(session.user.email).toBe('vikram.mehta@lawfirm.com');
    expect(session.user.role).toBe('partner');
    expect(session.token).toBeTruthy();

    // Verify session restoration from SecureStore
    const restored = await authService.getStoredSession();
    expect(restored).not.toBeNull();
    expect(restored?.user.email).toBe('vikram.mehta@lawfirm.com');
  });

  it('rejects passwords shorter than 6 characters', async () => {
    await expect(
      authService.loginWithEmail('counsel@firm.com', '123')
    ).rejects.toThrow(AuthError);
  });

  it('supports Google OAuth login and stores session', async () => {
    const session = await authService.loginWithGoogle();
    expect(session).toBeDefined();
    expect(session.user.name).toBe('Vikram Mehta');
    expect(session.token).toContain('sec_google_token_');

    const stored = await authService.getStoredSession();
    expect(stored?.user.name).toBe('Vikram Mehta');
  });

  it('registers new counsel account and establishes authenticated session', async () => {
    const session = await authService.registerUser(
      'priya.sharma@advocatehub.in',
      'secureLegalPass2026',
      'Advocate Priya Sharma',
      'Sharma Legal Chambers'
    );
    expect(session).toBeDefined();
    expect(session.user.email).toBe('priya.sharma@advocatehub.in');
    expect(session.user.name).toBe('Advocate Priya Sharma');
    expect(session.user.firm).toBe('Sharma Legal Chambers');

    const stored = await authService.getStoredSession();
    expect(stored).not.toBeNull();
    expect(stored?.user.email).toBe('priya.sharma@advocatehub.in');
  });

  it('clears session securely upon logout', async () => {
    await authService.loginWithGoogle();
    let session = await authService.getStoredSession();
    expect(session).not.toBeNull();

    await authService.logout();
    session = await authService.getStoredSession();
    expect(session).toBeNull();
  });
});
