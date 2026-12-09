import React, { useEffect } from 'react';
import { useRouter } from 'expo-router';
import { useAuth } from '@/store/AuthContext';
import { LoadingState } from '@/components/ui/LoadingState';

export default function Index() {
  const { session, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading) {
      if (session) {
        router.replace('/(app)/(tabs)');
      } else {
        router.replace('/(auth)/login');
      }
    }
  }, [session, isLoading, router]);

  return <LoadingState fullScreen message="Loading AdvocateCaseHub..." />;
}
