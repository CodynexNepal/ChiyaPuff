import React, { useCallback, useEffect, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, EmptyState } from '../components/UI';
import { NotificationPrefsModal } from '../components/NotificationPrefsModal';
import { CardListSkeleton } from '../components/Skeleton';
import { api } from '../services/api';
import { useRealtimeStore } from '../store/realtimeStore';
import { COLORS, FONTS, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { NotificationItem } from '../types';

export function NotificationsScreen() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [prefsVisible, setPrefsVisible] = useState(false);

  const notifVersion = useRealtimeStore((s) => s.versions.notifications);
  const refreshUnreadCount = useRealtimeStore((s) => s.refreshUnreadCount);

  const loadNotifications = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else if (items.length === 0) setLoading(true);
    try {
      const res = await api.get('/notifications', { params: { limit: 40 } });
      setItems(res.data.data);
      void refreshUnreadCount();
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [items.length, refreshUnreadCount]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications, notifVersion]);

  const markRead = async (id: string) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setItems((curr) => curr.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      void refreshUnreadCount();
    } catch {
      // ignore
    }
  };

  const markAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setItems((curr) => curr.map((n) => ({ ...n, isRead: true })));
      void refreshUnreadCount();
    } catch {
      // ignore
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <Text style={styles.topTitle}>Activity</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Button
            title="Mark all read"
            variant="soft"
            onPress={markAllRead}
            style={{ minHeight: 36, paddingHorizontal: 14 }}
          />
          <TouchableOpacity
            onPress={() => setPrefsVisible(true)}
            style={styles.prefsBtn}
            accessibilityLabel="Notification settings"
          >
            <Ionicons name="settings-outline" size={18} color={COLORS.dark} />
          </TouchableOpacity>
        </View>
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: SPACING.md }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadNotifications(true)} />}
        ListEmptyComponent={
          loading ? (
            <CardListSkeleton count={4} />
          ) : (
            <EmptyState
              icon="notifications-outline"
              title="All caught up"
              subtitle="Proposals, meetup reminders, and community replies appear here."
            />
          )
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => !item.isRead && markRead(item.id)}
            style={[styles.card, !item.isRead && styles.cardUnread]}
          >
            <View style={styles.iconCircle}>
              <Ionicons name="cafe-outline" size={18} color={COLORS.primary} />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <View style={styles.rowBetween}>
                <Text style={styles.title}>{item.title}</Text>
                {!item.isRead ? <View style={styles.unreadDot} /> : null}
              </View>
              <Text style={styles.body}>{item.body}</Text>
              <Text style={styles.time}>
                {new Date(item.createdAt).toLocaleString()}
              </Text>
            </View>
          </TouchableOpacity>
        )}
      />

      <NotificationPrefsModal
        visible={prefsVisible}
        onClose={() => setPrefsVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  topTitle: { ...TYPOGRAPHY.h2, color: COLORS.dark },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    marginBottom: 10,
  },
  cardUnread: {
    borderColor: COLORS.primary,
    backgroundColor: '#FFFDF9',
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.accent },
  title: { fontFamily: FONTS.sansSemiBold, fontSize: 15, color: COLORS.dark },
  body: { fontFamily: FONTS.sansRegular, fontSize: 14, color: COLORS.textSecondary, marginTop: 3 },
  time: { fontFamily: FONTS.sansRegular, fontSize: 12, color: COLORS.textSecondary, marginTop: 6 },
  prefsBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
