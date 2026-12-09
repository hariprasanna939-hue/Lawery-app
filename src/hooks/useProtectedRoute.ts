import { useEffect } from 'react';
import { useRouter, useSegments } from 'expo-router';
import { useAuth } from '@/store/AuthContext';

export function useProtectedRoute() {
  const { session, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;

    const inAuthGroup = segments[0] === '(auth)';

    if (!session && !inAuthGroup) {
      // Redirect unauthenticated advocate to login screen
      router.replace('/(auth)/login');
    } else if (session && inAuthGroup) {
      // Redirect authenticated advocate away from login to dashboard
      router.replace('/(app)/(tabs)');
    }
  }, [session, isLoading, segments, router]);
}
