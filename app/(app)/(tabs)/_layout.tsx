import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  Animated,
  Platform,
  Keyboard,
  useWindowDimensions,
} from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import {
  Home,
  Briefcase,
  Users,
  Calendar,
  User,
  Plus,
  Circle,
  type LucideIcon,
} from 'lucide-react-native';
import { colors, typography } from '@/theme';

type TabBarProps = Parameters<
  NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>
>[0];

type TabMeta = {
  label: string;
  Icon: LucideIcon;
};

// Symmetrical 4-tab layout flanking the center "+" button.
const LEFT_TABS = ['index', 'cases'] as const;
const RIGHT_TABS = ['clients', 'calendar'] as const;
const ADD_CASE_ROUTE = '/(app)/cases/new' as const;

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

type IconTabItemProps = {
  Icon: LucideIcon;
  isFocused: boolean;
  isCompact: boolean;
  badge?: string | number;
  accessibilityLabel: string;
  testID?: string;
  onPress: () => void;
  onLongPress: () => void;
};

function IconOnlyTabItem({
  Icon,
  isFocused,
  isCompact,
  badge,
  accessibilityLabel,
  testID,
  onPress,
  onLongPress,
}: IconTabItemProps) {
  const focusAnim = useRef(new Animated.Value(isFocused ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(focusAnim, {
      toValue: isFocused ? 1 : 0,
      friction: 7,
      tension: 130,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [focusAnim, isFocused]);

  const iconScale = focusAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.96, 1.08],
  });

  const indicatorScaleX = focusAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.3, 1],
  });

  return (
    <TouchableOpacity
      activeOpacity={0.72}
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: isFocused }}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={styles.tabItem}
    >
      <Animated.View
        style={[styles.iconWrap, { transform: [{ scale: iconScale }] }]}
      >
        <Icon
          size={isCompact ? 22 : 24}
          color={isFocused ? colors.primaryDark : colors.textSecondary}
          strokeWidth={isFocused ? 2.2 : 1.85}
        />

        {badge !== undefined && (
          <View style={styles.badgePill}>
            <Text style={styles.badgeText} numberOfLines={1}>
              {typeof badge === 'number' && badge > 99 ? '99+' : String(badge)}
            </Text>
          </View>
        )}
      </Animated.View>

      <Animated.View
        style={[
          styles.activeIndicator,
          {
            opacity: focusAnim,
            transform: [{ scaleX: indicatorScaleX }],
          },
        ]}
      />
    </TouchableOpacity>
  );
}

type CenterFabProps = {
  size: number;
  top: number;
  left: number;
  onPress: () => void;
};

function CenterAddCaseButton({ size, top, left, onPress }: CenterFabProps) {
  const pressScale = useRef(new Animated.Value(1)).current;

  const animateTo = (value: number) => {
    Animated.spring(pressScale, {
      toValue: value,
      friction: 6,
      tension: 180,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  };

  return (
    <Animated.View
      style={[
        styles.fabContainer,
        {
          top,
          left,
          width: size,
          height: size,
          borderRadius: size / 2,
          transform: [{ scale: pressScale }],
        },
      ]}
    >
      <Pressable
        onPress={onPress}
        onPressIn={() => animateTo(0.91)}
        onPressOut={() => animateTo(1)}
        accessibilityRole="button"
        accessibilityLabel="Add new case"
        style={[
          styles.fabButton,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
          },
        ]}
      >
        <Plus size={size >= 52 ? 28 : 25} color="#FFFFFF" strokeWidth={2.4} />
      </Pressable>
    </Animated.View>
  );
}

function FloatingTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
}: TabBarProps) {
  const router = useRouter();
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

  const horizontalMargin = isCompact ? 10 : 14;
  const dockWidth = Math.max(
    240,
    isTablet
      ? Math.min(width - horizontalMargin * 2, 480)
      : width - horizontalMargin * 2
  );

  // Curved pill geometry (computed dynamically for crisp scaling on every screen width)
  const geometry = useMemo(() => {
    const strokePad = 1.5;
    const pillHeight = isCompact ? 56 : 62;
    const archHeight = isCompact ? 13 : 15;
    const svgHeight = pillHeight + archHeight + strokePad * 2;
    const topY = archHeight + strokePad;
    const botY = topY + pillHeight;
    const leftX = strokePad;
    const rightX = dockWidth - strokePad;
    const cornerR = pillHeight / 2;
    const cx = dockWidth / 2;

    // Clamp arch width so it never crowds the rounded endcaps on narrow phones
    const maxArchSpan = Math.max(38, cx - (leftX + cornerR) - 8);
    const archSpan = Math.min(isCompact ? 54 : 64, maxArchSpan);

    const pathD = [
      `M ${leftX + cornerR} ${topY}`,
      `L ${cx - archSpan} ${topY}`,
      `C ${cx - archSpan * 0.45} ${topY}, ${cx - archSpan * 0.36} ${strokePad}, ${cx} ${strokePad}`,
      `C ${cx + archSpan * 0.36} ${strokePad}, ${cx + archSpan * 0.45} ${topY}, ${cx + archSpan} ${topY}`,
      `L ${rightX - cornerR} ${topY}`,
      `A ${cornerR} ${cornerR} 0 0 1 ${rightX - cornerR} ${botY}`,
      `L ${leftX + cornerR} ${botY}`,
      `A ${cornerR} ${cornerR} 0 0 1 ${leftX + cornerR} ${topY}`,
      'Z',
    ].join(' ');

    const fabSize = isCompact ? 48 : 54;
    const fabTop = strokePad + (isCompact ? 8 : 9);
    const fabLeft = cx - fabSize / 2;

    return {
      pillHeight,
      svgHeight,
      topY,
      cornerR,
      pathD,
      fabSize,
      fabTop,
      fabLeft,
    };
  }, [dockWidth, isCompact]);

  const routeMap = useMemo(() => {
    const map = new Map<
      string,
      { route: (typeof state.routes)[number]; index: number }
    >();
    state.routes.forEach((route, index) => {
      map.set(route.name, { route, index });
    });
    return map;
  }, [state.routes]);

  if (isKeyboardVisible) {
    return null;
  }

  const bottomOffset = Math.max(insets.bottom - 4, 12);

  const renderTabSlot = (routeName: string) => {
    const entry = routeMap.get(routeName);
    if (!entry) {
      return <View key={routeName} style={styles.tabItem} />;
    }

    const { route, index } = entry;
    const { options } = descriptors[route.key];
    const meta = TAB_META[route.name] ?? FALLBACK_META;
    const isFocused = state.index === index;

    const accessibilityLabel =
      options.tabBarAccessibilityLabel ??
      (typeof options.tabBarLabel === 'string'
        ? options.tabBarLabel
        : typeof options.title === 'string'
        ? options.title
        : meta.label);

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
      <IconOnlyTabItem
        key={route.key}
        Icon={meta.Icon}
        isFocused={isFocused}
        isCompact={isCompact}
        badge={options.tabBarBadge}
        accessibilityLabel={accessibilityLabel}
        testID={options.tabBarButtonTestID}
        onPress={onPress}
        onLongPress={onLongPress}
      />
    );
  };

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.floatingWrapper,
        {
          bottom: bottomOffset,
          paddingHorizontal: horizontalMargin,
        },
      ]}
    >
      <View
        pointerEvents="box-none"
        style={[
          styles.dockContainer,
          {
            width: dockWidth,
            height: geometry.svgHeight,
          },
        ]}
      >
        {/* Cross-platform curved pill shadow backdrop (prevents rectangular elevation artifacts) */}
        <View
          pointerEvents="none"
          style={[
            styles.pillShadowBackdrop,
            {
              top: geometry.topY,
              height: geometry.pillHeight,
              borderRadius: geometry.cornerR,
            },
          ]}
        />

        {/* Floating Capsule SVG with Smooth Center Crest */}
        <View pointerEvents="none" style={styles.svgLayer}>
          <Svg
            width={dockWidth}
            height={geometry.svgHeight}
            viewBox={`0 0 ${dockWidth} ${geometry.svgHeight}`}
          >
            <Path
              d={geometry.pathD}
              fill={colors.card}
              stroke="rgba(67, 41, 102, 0.11)"
              strokeWidth={1}
            />
          </Svg>
        </View>

        {/* Icon-Only Side Tabs */}
        <View
          style={[
            styles.iconsRow,
            {
              top: geometry.topY,
              height: geometry.pillHeight,
              paddingHorizontal: isCompact ? 8 : 10,
            },
          ]}
        >
          {LEFT_TABS.map(renderTabSlot)}
          <View style={styles.centerSpacer} />
          {RIGHT_TABS.map(renderTabSlot)}
        </View>

        {/* Elevated Center "+" Action Button */}
        <CenterAddCaseButton
          size={geometry.fabSize}
          top={geometry.fabTop}
          left={geometry.fabLeft}
          onPress={() => router.push(ADD_CASE_ROUTE)}
        />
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
  dockContainer: {
    position: 'relative',
  },
  pillShadowBackdrop: {
    position: 'absolute',
    left: 1.5,
    right: 1.5,
    backgroundColor: colors.card,
    ...Platform.select({
      ios: {
        shadowColor: '#12091C',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.12,
        shadowRadius: 18,
      },
      android: {
        elevation: 12,
      },
      web: {
        shadowColor: '#12091C',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.12,
        shadowRadius: 20,
      },
      default: {},
    }),
  },
  svgLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    ...Platform.select({
      ios: {
        shadowColor: '#12091C',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.06,
        shadowRadius: 6,
      },
      default: {},
    }),
  },
  iconsRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 2,
  },
  tabItem: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerSpacer: {
    flex: 1,
  },
  iconWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    width: 34,
    height: 30,
  },
  activeIndicator: {
    marginTop: 3,
    width: 14,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: colors.primaryDark,
  },
  fabContainer: {
    position: 'absolute',
    zIndex: 5,
    backgroundColor: colors.primaryDark,
    ...Platform.select({
      ios: {
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.34,
        shadowRadius: 10,
      },
      android: {
        elevation: 10,
      },
      web: {
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.32,
        shadowRadius: 12,
      },
      default: {},
    }),
  },
  fabButton: {
    backgroundColor: colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  badgePill: {
    position: 'absolute',
    top: -3,
    right: -4,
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
