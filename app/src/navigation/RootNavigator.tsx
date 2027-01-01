import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Keyboard,
  LayoutAnimation,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinkingOptions, NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import {
  BottomTabBarProps,
  createBottomTabNavigator,
} from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { BrandLogo } from '../components/BrandLogo';
import { LiveNotificationBanner } from '../components/LiveNotificationBanner';
import { CardListSkeleton } from '../components/Skeleton';
import { registerForPushNotificationsAsync } from '../services/notifications';
import { useAuthStore } from '../store/authStore';
import { useMessagingStore } from '../store/messagingStore';
import { useRealtimeStore } from '../store/realtimeStore';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../theme/tokens';
import { ForgotPasswordScreen, LoginScreen, RegisterScreen } from '../screens/AuthScreens';
import { OnboardingScreen } from '../screens/OnboardingScreen';
import { DiscoverScreen } from '../screens/DiscoverScreen';
import { CreateProposalScreen, ProposalsScreen } from '../screens/ProposalsScreen';
import { MeetupsScreen } from '../screens/MeetupsScreen';
import { CreateProblemScreen, ProblemsScreen } from '../screens/ProblemsScreen';
import { RoomsScreen } from '../screens/RoomsScreen';
import { CirclesScreen } from '../screens/CirclesScreen';
import { AnalyticsScreen } from '../screens/AnalyticsScreen';
import { FeedScreen } from '../screens/FeedScreen';
import { CreateStoryScreen } from '../screens/StoriesScreen';
import { NotificationsScreen } from '../screens/NotificationsScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { ChatsListScreen } from '../screens/ChatsListScreen';
import { ChatThreadScreen } from '../screens/ChatThreadScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigationRef = createNavigationContainerRef<any>();

const TAB_ICONS: Record<
  string,
  [keyof typeof Ionicons.glyphMap, keyof typeof Ionicons.glyphMap]
> = {
  Discover: ['compass', 'compass-outline'],
  Feed: ['newspaper', 'newspaper-outline'],
  Proposals: ['cafe', 'cafe-outline'],
  Meetups: ['calendar', 'calendar-outline'],
  Profile: ['person', 'person-outline'],
};

function TabDockButton({
  label,
  isFocused,
  activeIcon,
  inactiveIcon,
  onPress,
}: {
  label: string;
  isFocused: boolean;
  activeIcon: keyof typeof Ionicons.glyphMap;
  inactiveIcon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}) {
  const scale = useRef(new Animated.Value(isFocused ? 1 : 0.94)).current;

  useEffect(() => {
    Animated.spring(scale, {
      toValue: isFocused ? 1 : 0.94,
      useNativeDriver: true,
      speed: 22,
      bounciness: 6,
    }).start();
  }, [isFocused, scale]);

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={isFocused ? { selected: true } : {}}
      onPress={onPress}
      activeOpacity={0.85}
      style={[styles.dockItem, isFocused && styles.dockItemActive]}
    >
      <Animated.View style={[styles.dockItemInner, { transform: [{ scale }] }]}>
        <Ionicons
          name={isFocused ? activeIcon : inactiveIcon}
          size={19}
          color={isFocused ? COLORS.primary : '#BDB4AA'}
        />
        {isFocused ? (
          <Text style={styles.dockLabelActive} numberOfLines={1}>
            {label}
          </Text>
        ) : null}
      </Animated.View>
    </TouchableOpacity>
  );
}

function FloatingTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  if (keyboardVisible) {
    return null;
  }

  return (
    <View
      style={[
        styles.dockOuter,
        { paddingBottom: Math.max(insets.bottom, 12) },
      ]}
      pointerEvents="box-none"
    >
      <View style={[styles.dock, SHADOWS.md]}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const label =
            typeof options.tabBarLabel === 'string'
              ? options.tabBarLabel
              : options.title ?? route.name;
          const isFocused = state.index === index;
          const [activeIcon, inactiveIcon] = TAB_ICONS[route.name] || [
            'ellipse',
            'ellipse-outline',
          ];

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
              navigation.navigate(route.name);
            }
          };

          return (
            <TabDockButton
              key={route.key}
              label={label}
              isFocused={isFocused}
              activeIcon={activeIcon}
              inactiveIcon={inactiveIcon}
              onPress={onPress}
            />
          );
        })}
      </View>
    </View>
  );
}

function MainTabs({
  navigation,
}: {
  navigation: { navigate: (screen: string) => void };
}) {
  const unreadCount = useRealtimeStore((s) => s.unreadCount);
  const chatUnreadCount = useMessagingStore((s) =>
    s.conversations.reduce((acc, c) => acc + (c.unreadCount || 0), 0),
  );

  return (
    <Tab.Navigator
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        animation: 'shift',
        headerStyle: {
          backgroundColor: COLORS.background,
        },
        headerShadowVisible: false,
        headerTintColor: COLORS.dark,
        headerTitleAlign: 'left',
        headerTitleContainerStyle: { marginLeft: 6 },
        headerTitle: () => <BrandLogo size={36} showWordmark />,
        headerRight: () => (
          <View style={styles.headerActions}>
            <TouchableOpacity
              onPress={() => navigation.navigate('Problems')}
              style={styles.headerIconBtn}
              accessibilityLabel="Problem of the Day"
            >
              <Ionicons name="bulb-outline" size={18} color={COLORS.primary} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => navigation.navigate('Chats')}
              style={styles.headerIconBtn}
              accessibilityLabel="Chats"
            >
              <Ionicons name="chatbubble-ellipses-outline" size={19} color={COLORS.primary} />
              {chatUnreadCount > 0 ? (
                <View style={styles.unreadBadge}>
                  <Text style={styles.unreadBadgeText}>
                    {chatUnreadCount > 9 ? '9+' : chatUnreadCount}
                  </Text>
                </View>
              ) : null}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => navigation.navigate('Notifications')}
              style={styles.headerIconBtn}
              accessibilityLabel="Notifications"
            >
              <Ionicons name="notifications-outline" size={19} color={COLORS.primary} />
              {unreadCount > 0 ? (
                <View style={styles.unreadBadge}>
                  <Text style={styles.unreadBadgeText}>
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </Text>
                </View>
              ) : null}
            </TouchableOpacity>
          </View>
        ),
      }}
    >
      <Tab.Screen name="Discover" component={DiscoverScreen} />
      <Tab.Screen name="Feed" component={FeedScreen} />
      <Tab.Screen name="Proposals" component={ProposalsScreen} />
      <Tab.Screen name="Meetups" component={MeetupsScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const linking: LinkingOptions<any> = {
  prefixes: ['chiyapuff://'],
  config: {
    screens: {
      Main: {
        screens: {
          Discover: 'discover',
          Feed: 'feed',
          Proposals: 'proposals',
          Meetups: 'meetups',
          Profile: 'profile',
        },
      },
    },
  },
};

export function RootNavigator() {
  const user = useAuthStore((s) => s.user);
  const isHydrated = useAuthStore((s) => s.isHydrated);
  const hydrate = useAuthStore((s) => s.hydrate);
  const startRealtime = useRealtimeStore((s) => s.start);
  const stopRealtime = useRealtimeStore((s) => s.stop);
  const connectMessaging = useMessagingStore((s) => s.connect);
  const disconnectMessaging = useMessagingStore((s) => s.disconnect);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (user) {
      startRealtime();
      void connectMessaging(user.id);
      void registerForPushNotificationsAsync();
    } else {
      stopRealtime();
      disconnectMessaging();
    }
    return () => {
      stopRealtime();
      disconnectMessaging();
    };
  }, [user, startRealtime, stopRealtime, connectMessaging, disconnectMessaging]);

  useEffect(() => {
    if (!user) return;
    let subscription: { remove: () => void } | undefined;

    const openFromNotificationData = (data: Record<string, unknown> | undefined) => {
      if (!navigationRef.isReady()) return;
      const convId =
        typeof data?.conversationId === 'string' ? data.conversationId : undefined;
      if (convId) {
        navigationRef.navigate('ChatThread', { conversationId: convId });
      } else {
        navigationRef.navigate('Notifications');
      }
    };

    void (async () => {
      try {
        const Notifications = await import('expo-notifications');
        const initial = await Notifications.getLastNotificationResponseAsync();
        if (initial?.notification?.request?.content?.data) {
          openFromNotificationData(
            initial.notification.request.content.data as Record<string, unknown>,
          );
        }
        subscription = Notifications.addNotificationResponseReceivedListener((res) => {
          openFromNotificationData(
            res.notification.request.content.data as Record<string, unknown> | undefined,
          );
        });
      } catch {
        // Ignore in environments without expo-notifications support
      }
    })();

    return () => {
      subscription?.remove();
    };
  }, [user]);

  if (!isHydrated) {
    return (
      <View
        style={{
          flex: 1,
          paddingTop: 64,
          backgroundColor: COLORS.background,
        }}
      >
        <CardListSkeleton count={4} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <NavigationContainer ref={navigationRef} linking={linking}>
        <Stack.Navigator
          screenOptions={{
            animation: 'slide_from_right',
            headerStyle: { backgroundColor: COLORS.surface },
            headerTintColor: COLORS.dark,
            headerShadowVisible: false,
            headerTitleStyle: {
              fontFamily: FONTS.displaySemiBold,
              fontSize: 18,
              color: COLORS.dark,
            },
          }}
        >
          {!user ? (
            <>
              <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
              <Stack.Screen name="Register" component={RegisterScreen} options={{ title: 'Create Account' }} />
              <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} options={{ title: 'Reset Password' }} />
            </>
          ) : !user.onboardingCompleted ? (
            <Stack.Screen name="Onboarding" component={OnboardingScreen} options={{ headerShown: false }} />
          ) : (
            <>
              <Stack.Screen name="Main" component={MainTabs} options={{ headerShown: false }} />
              <Stack.Screen name="Problems" component={ProblemsScreen} options={{ title: 'Problem of the Day' }} />
              <Stack.Screen name="Rooms" component={RoomsScreen} options={{ title: 'Build Together Rooms' }} />
              <Stack.Screen name="Circles" component={CirclesScreen} options={{ title: 'Tea Circles' }} />
              <Stack.Screen name="Analytics" component={AnalyticsScreen} options={{ title: 'Creator & Impact Analytics' }} />
              <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ title: 'Notifications' }} />
              <Stack.Screen name="Chats" component={ChatsListScreen} options={{ headerShown: false }} />
              <Stack.Screen name="ChatThread" component={ChatThreadScreen} options={{ title: 'Chat' }} />
              <Stack.Screen name="UserProfile" component={ProfileScreen} options={{ title: 'Member Profile' }} />
              <Stack.Screen
                name="CreateProposal"
                component={CreateProposalScreen}
                options={{ title: 'Send Tea Proposal', animation: 'fade_from_bottom' }}
              />
              <Stack.Screen
                name="CreateProblem"
                component={CreateProblemScreen}
                options={{ title: 'Publish Problem', animation: 'fade_from_bottom' }}
              />
              <Stack.Screen
                name="CreateStory"
                component={CreateStoryScreen}
                options={{ title: 'Share Tea Story', animation: 'fade_from_bottom' }}
              />
            </>
          )}
        </Stack.Navigator>
      </NavigationContainer>
      <LiveNotificationBanner
        onPress={(toast) => {
          if (!navigationRef.isReady()) return;
          if (toast.conversationId) {
            navigationRef.navigate('ChatThread', {
              conversationId: toast.conversationId,
            });
          } else {
            navigationRef.navigate('Notifications');
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  dockOuter: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 14,
    backgroundColor: 'transparent',
  },
  dock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.dark,
    borderRadius: 30,
    padding: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  dockItem: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 44,
    paddingHorizontal: 12,
    borderRadius: 22,
  },
  dockItemInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  dockItemActive: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 15,
  },
  dockLabelActive: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12.5,
    color: COLORS.primary,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 14,
    gap: 7,
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.error,
    borderWidth: 1.5,
    borderColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  unreadBadgeText: {
    fontFamily: FONTS.sansBold,
    fontSize: 10,
    lineHeight: 11,
    includeFontPadding: false,
    textAlign: 'center',
    textAlignVertical: 'center',
    color: COLORS.surface,
  },
});
