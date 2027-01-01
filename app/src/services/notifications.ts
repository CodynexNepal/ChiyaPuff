import { Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import { api } from './api';

export async function registerForPushNotificationsAsync(): Promise<void> {
  try {
    // Expo Go on Android removed remote push notifications in SDK 53+;
    // skip remote push token registration in storeClient to avoid Expo Go runtime errors.
    if (
      Platform.OS === 'android' &&
      Constants.executionEnvironment === ExecutionEnvironment.StoreClient
    ) {
      return;
    }

    const Notifications = await import('expo-notifications');

    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('chiya-guff-alerts', {
        name: 'Cup of Tea Alerts',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 200, 120, 200],
        lightColor: '#B86B35',
        sound: 'default',
      });
    }

    if (!Device.isDevice) {
      return;
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') {
      return;
    }

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    let pushToken: string | undefined;

    if (projectId) {
      const expoToken = await Notifications.getExpoPushTokenAsync({ projectId });
      pushToken = expoToken.data;
    } else {
      const deviceToken = await Notifications.getDevicePushTokenAsync();
      if (typeof deviceToken.data === 'string') {
        pushToken = deviceToken.data;
      }
    }

    if (pushToken) {
      await api.post('/notifications/push-token', { pushToken });
    }
  } catch {
    // Ignore push registration failures in unsupported environments
  }
}

export async function presentLocalNotification(
  title: string,
  body: string,
  data?: Record<string, unknown>,
): Promise<void> {
  try {
    const Notifications = await import('expo-notifications');
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('chiya-guff-alerts', {
        name: 'Cup of Tea Alerts',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 200, 120, 200],
        lightColor: '#B86B35',
        sound: 'default',
      });
    }
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        data: data ?? {},
        sound: 'default',
        ...(Platform.OS === 'android' ? { channelId: 'chiya-guff-alerts' } : {}),
      },
      trigger: null,
    });
  } catch {
    // Ignore if local notifications are not permitted
  }
}

export async function playNotificationSound(): Promise<void> {
  try {
    const { createAudioPlayer, setAudioModeAsync } = await import('expo-audio');
    await setAudioModeAsync({ playsInSilentMode: true });
    const player = createAudioPlayer(require('../../assets/notify.wav'));
    player.play();
    setTimeout(() => {
      try {
        player.remove();
      } catch {
        // ignore cleanup error
      }
    }, 1500);
  } catch {
    // Ignore audio errors if device audio is unavailable
  }
}
