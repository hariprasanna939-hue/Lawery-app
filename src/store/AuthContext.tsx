import React, { createContext, useContext, useState, useEffect } from 'react';
import { AuthSession, UserProfile } from '@/types';
import { authService, AuthError } from '@/services/auth.service';
import { queryClient } from '@/services/queryClient';
import { casesService } from '@/services/cases.service';
import { clientsService } from '@/services/clients.service';
import { calendarService } from '@/services/calendar.service';
import { documentsService } from '@/services/documents.service';
import { causeListService } from '@/services/causelist.service';

interface AuthContextType {
  session: AuthSession | null;
  isLoading: boolean;
  error: string | null;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, fullName?: string, firmName?: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (updates: Partial<UserProfile>) => Promise<void>;
  updatePreferences: (prefs: Record<string, boolean>) => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function restoreSession() {
      try {
        const storedSession = await authService.getStoredSession();
        setSession(storedSession);
      } catch (err) {
        console.error('Session restoration failed:', err);
      } finally {
        setIsLoading(false);
      }
    }

    restoreSession();
  }, []);

  const loginWithEmail = async (email: string, password: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const newSession = await authService.loginWithEmail(email, password);
      setSession(newSession);
    } catch (err: unknown) {
      if (err instanceof AuthError) {
        setError(err.message);
      } else {
        setError('Authentication failed. Please check your credentials and try again.');
      }
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (email: string, password: string, fullName?: string, firmName?: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const newSession = await authService.registerUser(email, password, fullName, firmName);
      setSession(newSession);
    } catch (err: unknown) {
      if (err instanceof AuthError) {
        setError(err.message);
      } else {
        setError('Account registration failed. Please check your details and try again.');
      }
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const loginWithGoogle = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const newSession = await authService.loginWithGoogle();
      setSession(newSession);
    } catch (err: unknown) {
      setError('Google sign-in was canceled or encountered an error.');
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    setIsLoading(true);
    try {
      await authService.logout();
      setSession(null);
      // Evict all sensitive legal records, cases, clients, documents from memory caches
      casesService.clearCache();
      clientsService.clearCache();
      calendarService.clearCache();
      documentsService.clearCache();
      causeListService.clearCache();
      try {
        const { notificationsService } = await import('@/services/notifications.service');
        notificationsService.clearCache();
      } catch {
        // Ignored in runtimes without notification module
      }
      queryClient.clear();
    } finally {
      setIsLoading(false);
    }
  };

  const updateProfile = async (updates: Partial<UserProfile>) => {
    if (!session?.user?.id) return;
    try {
      const updatedUser = await authService.updateUserProfile(session.user.id, updates);
      setSession((prev) => (prev ? { ...prev, user: { ...prev.user, ...updatedUser } } : null));
    } catch (err: unknown) {
      console.warn('Error updating profile in AuthContext:', err);
      throw err;
    }
  };

  const updatePreferences = async (prefs: Record<string, boolean>) => {
    if (!session?.user?.id) return;
    try {
      await authService.updatePreferences(session.user.id, prefs);
      setSession((prev) =>
        prev
          ? {
              ...prev,
              user: {
                ...prev.user,
                preferences: { ...prev.user.preferences, ...prefs },
              },
            }
          : null
      );
    } catch (err: unknown) {
      console.warn('Error updating preferences in AuthContext:', err);
      throw err;
    }
  };

  const clearError = () => {
    setError(null);
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        isLoading,
        error,
        loginWithEmail,
        register,
        loginWithGoogle,
        logout,
        updateProfile,
        updatePreferences,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
