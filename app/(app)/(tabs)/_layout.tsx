import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Platform,
  Keyboard,
  useWindowDimensions,
} from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Home,
  Briefcase,
  Users,
  Calendar,
  User,
  Circle,
  type LucideIcon,
} from 'lucide-react-native';
import { colors, radii, shadows, typography } from '@/theme';

type TabBarProps = Parameters<
  NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>
>[0];

type TabMeta = {
  label: string;
  Icon: LucideIcon;
};

const TAB_META: Record<string, TabMeta> = {
  index: {
    label: 'Home',
    Icon: Home,
  },
  cases: {
    label: 'Cases',
    Icon: Briefcase,
  },
  clients: {
    label: 'Clients',
    Icon: Users,
  },
  calendar: {
    label: 'Calendar',
    Icon: Calendar,
  },
  profile: {
    label: 'Profile',
    Icon: User,
  },
};

const FALLBACK_META: TabMeta = {
  label: 'Tab',
  Icon: Circle,
};

type TabItemProps = {
  label: string;
  Icon: LucideIcon;
  isFocused: boolean;
  isCompact: boolean;
  badge?: string | number;
  accessibilityLabel?: string;
  testID?: string;
  onPress: () => void;
  onLongPress: () => void;
};

function FloatingTabItem({
  label,
  Icon,
  isFocused,
  isCompact,
  badge,
  accessibilityLabel,
  testID,
  onPress,
  onLongPress,
}: TabItemProps) {
  const focusAnim = useRef(new Animated.Value(isFocused ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(focusAnim, {
      toValue: isFocused ? 1 : 0,
      friction: 7,
      tension: 120,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [focusAnim, isFocused]);

  const emblemScale = focusAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.95, 1.04],
  });

  return (
    <TouchableOpacity
      activeOpacity={0.78}
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="tab"
      accessibilityState={isFocused ? { selected: true } : {}}
      accessibilityLabel={accessibilityLabel ?? label}
      testID={testID}
      style={styles.tabItem}
    >
      <Animated.View
        style={[
          styles.emblemOuter,
          isFocused && styles.emblemOuterActive,
          { transform: [{ scale: emblemScale }] },
        ]}
      >
        <View
          style={[
            styles.emblemInner,
            isCompact && styles.emblemInnerCompact,
            isFocused && styles.emblemInnerActive,
          ]}
        >
          <Icon
            size={isFocused ? (isCompact ? 17 : 19) : isCompact ? 19 : 21}
            color={isFocused ? colors.textInverse : colors.textSecondary}
            strokeWidth={isFocused ? 2.2 : 1.85}
          />
          {badge !== undefined && (
            <View style={styles.badgePill}>
              <Text style={styles.badgeText} numberOfLines={1}>
                {typeof badge === 'number' && badge > 99 ? '99+' : String(badge)}
              </Text>
            </View>
          )}
        </View>
      </Animated.View>

      <Text
        style={[
          styles.label,
          isCompact && styles.labelCompact,
          isFocused ? styles.labelActive : styles.labelInactive,
        ]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.82}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

function FloatingTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
}: TabBarProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

  const isCompact = width < 360;
  const isTablet = width >= 680;

  useEffect(() => {
    const showEvent =
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent =
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, () =>
      setIsKeyboardVisible(true)
    );
    const hideSub = Keyboard.addListener(hideEvent, () =>
      setIsKeyboardVisible(false)
    );

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  if (isKeyboardVisible) {
    return null;
  }

  const bottomOffset = Math.max(insets.bottom - 6, 12);

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.floatingWrapper,
        {
          bottom: bottomOffset,
          paddingHorizontal: isCompact ? 10 : 14,
        },
      ]}
    >
      <View style={[styles.dockShadow, isTablet && styles.dockTablet]}>
        <View
          style={[
            styles.dockSurface,
            isCompact && styles.dockSurfaceCompact,
          ]}
        >
          {state.routes.map((route, index) => {
            const { options } = descriptors[route.key];
            const flattenedItemStyle = StyleSheet.flatten(
              options.tabBarItemStyle
            );
            const hiddenByHref =
              (options as { href?: string | null }).href === null;

            if (hiddenByHref || flattenedItemStyle?.display === 'none') {
              return null;
            }

            const meta = TAB_META[route.name] ?? FALLBACK_META;
            const isFocused = state.index === index;

            const label =
              typeof options.tabBarLabel === 'string'
                ? options.tabBarLabel
                : typeof options.title === 'string'
                ? options.title
                : meta.label;

            const onPress = () => {
              const event = emitter.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });

              if (!isFocused && !event.defaultPrevented) {
                navigateToTab(route.key);
              }
            };

            const onLongPress = () => {
              emitter.emit({
                type: 'tabLongPress',
                target: route.key,
              });
            };

            return (
              <FloatingTabItem
                key={route.key}
                label={label}
                Icon={meta.Icon}
                isFocused={isFocused}
                isCompact={isCompact}
                badge={options.tabBarBadge}
                accessibilityLabel={options.tabBarAccessibilityLabel}
                testID={options.tabBarButtonTestID}
                onPress={onPress}
                onLongPress={onLongPress}
              />
            );
          })}
        </View>
      </View>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="cases" options={{ title: 'Cases' }} />
      <Tabs.Screen name="clients" options={{ title: 'Clients' }} />
      <Tabs.Screen name="calendar" options={{ title: 'Calendar' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  floatingWrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 50,
  },
  dockShadow: {
    width: '100%',
    borderRadius: 28,
    backgroundColor: colors.card,
    ...shadows.floatingNav,
    ...Platform.select({
      android: { elevation: 14 },
      default: {},
    }),
  },
  dockTablet: {
    maxWidth: 520,
  },
  dockSurface: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.card,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(67, 41, 102, 0.12)',
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 9,
  },
  dockSurfaceCompact: {
    paddingHorizontal: 5,
    paddingTop: 7,
    paddingBottom: 8,
  },
  tabItem: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  emblemOuter: {
    padding: 3,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: 'transparent',
    marginBottom: 2,
  },
  emblemOuterActive: {
    backgroundColor: 'rgba(67, 41, 102, 0.10)',
    borderColor: 'rgba(67, 41, 102, 0.18)',
  },
  emblemInner: {
    minWidth: 44,
    height: 30,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  emblemInnerCompact: {
    minWidth: 38,
    height: 28,
  },
  emblemInnerActive: {
    backgroundColor: colors.primaryDark,
    ...shadows.sm,
  },
  label: {
    fontSize: typography.sizes.micro + 0.5,
    letterSpacing: 0.1,
    textAlign: 'center',
    width: '100%',
  },
  labelCompact: {
    fontSize: 9.5,
  },
  labelActive: {
    color: colors.primaryDark,
    fontWeight: typography.weights.bold,
  },
  labelInactive: {
    color: colors.textSecondary,
    fontWeight: typography.weights.semibold,
  },
  badgePill: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    backgroundColor: '#DC2626',
    borderWidth: 1.5,
    borderColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: typography.weights.bold,
    lineHeight: 11,
  },
});
