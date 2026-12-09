import React, { useEffect } from 'react';
import { Stack, useRouter } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/services/queryClient';
import { AuthProvider } from '@/store/AuthContext';
import { ErrorBoundary } from '@/components/layout/ErrorBoundary';
import { useProtectedRoute } from '@/hooks/useProtectedRoute';
import { hearingRemindersService } from '@/services/hearingReminders.service';

function NavigationRoot() {
  useProtectedRoute();
  const router = useRouter();

  useEffect(() => {
    const cleanup = hearingRemindersService.setupNotificationNavigation((route) => {
      router.push(route as any);
    });
    return cleanup;
  }, [router]);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(app)" />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <NavigationRoot />
          </AuthProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
