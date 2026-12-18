import React from 'react';
import { View, StyleSheet, ColorValue } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Home,
  Briefcase,
  Users,
  Calendar,
  User,
} from 'lucide-react-native';
import { colors, radii, shadows, typography } from '@/theme';

export default function TabsLayout() {
  const insets = useSafeAreaInsets();

  const renderTabIcon = (
    IconComponent: typeof Home,
    color: ColorValue,
    focused: boolean
  ) => (
    <View style={[styles.iconPill, focused && styles.iconPillActive]}>
      <IconComponent color={String(color)} size={20} strokeWidth={focused ? 2.3 : 1.9} />
    </View>
  );

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primaryDark,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 64 + insets.bottom,
          paddingBottom: Math.max(insets.bottom, 10),
          paddingTop: 8,
          ...shadows.floatingNav,
        },
        tabBarLabelStyle: {
          fontSize: typography.sizes.micro + 0.5,
          fontWeight: typography.weights.semibold,
          marginTop: 2,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, focused }) => renderTabIcon(Home, color, focused),
        }}
      />
      <Tabs.Screen
        name="cases"
        options={{
          title: 'Cases',
          tabBarIcon: ({ color, focused }) => renderTabIcon(Briefcase, color, focused),
        }}
      />
      <Tabs.Screen
        name="clients"
        options={{
          title: 'Clients',
          tabBarIcon: ({ color, focused }) => renderTabIcon(Users, color, focused),
        }}
      />
      <Tabs.Screen
        name="calendar"
        options={{
          title: 'Calendar',
          tabBarIcon: ({ color, focused }) => renderTabIcon(Calendar, color, focused),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, focused }) => renderTabIcon(User, color, focused),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconPill: {
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconPillActive: {
    backgroundColor: colors.lavenderSoft,
  },
});
