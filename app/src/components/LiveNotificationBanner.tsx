import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LiveToast, useRealtimeStore } from '../store/realtimeStore';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../theme/tokens';

export function LiveNotificationBanner({
  onPress,
}: {
  onPress?: (toast: LiveToast) => void;
}) {
  const insets = useSafeAreaInsets();
  const liveToast = useRealtimeStore((s) => s.liveToast);
  const clearToast = useRealtimeStore((s) => s.clearToast);

  if (!liveToast) return null;

  return (
    <View
      style={[styles.wrap, { top: Math.max(insets.top, 10) + 6 }]}
      pointerEvents="box-none"
    >
      <TouchableOpacity
        activeOpacity={0.92}
        onPress={() => {
          const current = liveToast;
          clearToast();
          onPress?.(current);
        }}
        style={[styles.toast, SHADOWS.md]}
      >
        <View style={styles.iconBox}>
          <Ionicons name="notifications" size={18} color={COLORS.surface} />
        </View>
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={styles.title} numberOfLines={1}>
            {liveToast.title}
          </Text>
          {liveToast.body ? (
            <Text style={styles.body} numberOfLines={2}>
              {liveToast.body}
            </Text>
          ) : null}
        </View>
        <TouchableOpacity onPress={clearToast} hitSlop={8}>
          <Ionicons name="close" size={18} color="#B8AEA4" />
        </TouchableOpacity>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: SPACING.md,
    right: SPACING.md,
    zIndex: 999,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.dark,
    borderRadius: RADIUS.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13.5,
    color: COLORS.surface,
  },
  body: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    color: '#DDD3C9',
    marginTop: 2,
  },
});
