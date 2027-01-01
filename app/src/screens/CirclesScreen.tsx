import React, { useCallback, useEffect, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CustomModal } from '../components/CustomModal';
import { Button, EmptyState, Input } from '../components/UI';
import { CardListSkeleton } from '../components/Skeleton';
import { api } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { COLORS, FONTS, SHADOWS, SPACING, TYPOGRAPHY } from '../theme/tokens';

interface CircleItem {
  id: string;
  hostId: string;
  title: string;
  topic: string;
  area: string;
  scheduledAt: string;
  maxMembers: number;
  description?: string | null;
  confirmedCount: number;
  waitlistCount: number;
  myRsvp: 'CONFIRMED' | 'WAITLIST' | 'CANCELLED' | null;
  host?: { profile?: { fullName?: string } | null };
}

export function CirclesScreen({
  navigation,
}: {
  navigation?: { navigate: (s: string, p?: Record<string, unknown>) => void };
}) {
  const me = useAuthStore((s) => s.user);
  const [circles, setCircles] = useState<CircleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState('');
  const [area, setArea] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorModal, setErrorModal] = useState<string | null>(null);

  const loadCircles = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await api.get('/circles');
      setCircles(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch {
      setCircles([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadCircles();
  }, [loadCircles]);

  const toggleRsvp = async (circle: CircleItem) => {
    try {
      if (circle.myRsvp === 'CONFIRMED' || circle.myRsvp === 'WAITLIST') {
        await api.delete(`/circles/${circle.id}/rsvp`);
      } else {
        await api.post(`/circles/${circle.id}/rsvp`);
      }
      await loadCircles(true);
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      setErrorModal(
        status === 404
          ? 'Tea Circles service is being updated on the server. Please deploy the latest backend update.'
          : 'Could not update RSVP right now. Please try again.',
      );
    }
  };

  const handleCreate = async () => {
    if (!title.trim() || !topic.trim() || !area.trim()) {
      setErrorModal('Please enter title, topic, and area.');
      return;
    }
    if (saving) return;
    setSaving(true);
    try {
      const nextWeek = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
      await api.post('/circles', {
        title: title.trim(),
        topic: topic.trim(),
        area: area.trim(),
        scheduledAt: nextWeek,
        maxMembers: 6,
      });
      setTitle('');
      setTopic('');
      setArea('');
      setCreateOpen(false);
      await loadCircles(true);
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      const apiMsg = (err as { response?: { data?: { error?: { message?: string } } } })
        ?.response?.data?.error?.message;
      setCreateOpen(false);
      setErrorModal(
        status === 404
          ? 'Tea Circles is not live on the server yet. Deploy the updated backend and run database migrations to enable creating circles.'
          : apiMsg || 'Could not create circle right now. Please try again.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerInner}>
          <View style={{ flex: 1 }}>
            <Text style={styles.kicker}>SMALL GROUPS (4–8)</Text>
            <Text style={styles.pageTitle}>Tea Circles</Text>
            <CustomModal
        visible={errorModal !== null}
        title="Unable to complete action"
        message={errorModal || ''}
        icon="alert-circle-outline"
        destructive
        confirmText="Okay"
        cancelText={null}
        onConfirm={() => setErrorModal(null)}
        onClose={() => setErrorModal(null)}
      />
    </View>
          <TouchableOpacity
            onPress={() => setCreateOpen(true)}
            style={styles.newBtn}
            activeOpacity={0.85}
          >
            <Ionicons name="add" size={16} color={COLORS.surface} />
            <Text style={styles.newBtnText}>Host Circle</Text>
          </TouchableOpacity>
          <CustomModal
        visible={errorModal !== null}
        title="Unable to complete action"
        message={errorModal || ''}
        icon="alert-circle-outline"
        destructive
        confirmText="Okay"
        cancelText={null}
        onConfirm={() => setErrorModal(null)}
        onClose={() => setErrorModal(null)}
      />
    </View>
        <CustomModal
        visible={errorModal !== null}
        title="Unable to complete action"
        message={errorModal || ''}
        icon="alert-circle-outline"
        destructive
        confirmText="Okay"
        cancelText={null}
        onConfirm={() => setErrorModal(null)}
        onClose={() => setErrorModal(null)}
      />
    </View>

      <FlatList
        data={circles}
        keyExtractor={(c) => c.id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadCircles(true)} />}
        ListEmptyComponent={
          loading ? (
            <View style={styles.centered}>
              <CardListSkeleton count={2} />
              <CustomModal
        visible={errorModal !== null}
        title="Unable to complete action"
        message={errorModal || ''}
        icon="alert-circle-outline"
        destructive
        confirmText="Okay"
        cancelText={null}
        onConfirm={() => setErrorModal(null)}
        onClose={() => setErrorModal(null)}
      />
    </View>
          ) : (
            <View style={styles.centered}>
              <EmptyState
                icon="people-circle-outline"
                title="No upcoming Tea Circles"
                subtitle="Host a 4–8 person circle around a topic or neighborhood."
              />
              <CustomModal
        visible={errorModal !== null}
        title="Unable to complete action"
        message={errorModal || ''}
        icon="alert-circle-outline"
        destructive
        confirmText="Okay"
        cancelText={null}
        onConfirm={() => setErrorModal(null)}
        onClose={() => setErrorModal(null)}
      />
    </View>
          )
        }
        renderItem={({ item }) => {
          const isJoined = item.myRsvp === 'CONFIRMED' || item.myRsvp === 'WAITLIST';
          const isFull = item.confirmedCount >= item.maxMembers;
          return (
            <View style={[styles.card, SHADOWS.sm]}>
              <View style={styles.topRow}>
                <Text style={styles.topicPill}>{item.topic}</Text>
                <Text style={styles.seatsText}>
                  {item.confirmedCount}/{item.maxMembers} seats
                  {item.waitlistCount > 0 ? ` · ${item.waitlistCount} waitlisted` : ''}
                </Text>
                <CustomModal
        visible={errorModal !== null}
        title="Unable to complete action"
        message={errorModal || ''}
        icon="alert-circle-outline"
        destructive
        confirmText="Okay"
        cancelText={null}
        onConfirm={() => setErrorModal(null)}
        onClose={() => setErrorModal(null)}
      />
    </View>
              <Text style={styles.title}>{item.title}</Text>
              <View style={styles.hostRow}>
                <Text style={styles.meta}>Hosted by </Text>
                <TouchableOpacity
                  activeOpacity={0.75}
                  onPress={() => {
                    if (!navigation || !item.hostId) return;
                    if (item.hostId === me?.id) {
                      navigation.navigate('Main', { screen: 'Profile' });
                    } else {
                      navigation.navigate('UserProfile', { userId: item.hostId });
                    }
                  }}
                >
                  <Text style={styles.hostNameLink}>
                    {item.host?.profile?.fullName || 'Member'}
                  </Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.meta}>
                {item.area} ·{' '}
                {new Date(item.scheduledAt).toLocaleString([], {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: true,
                })}
              </Text>
              <Button
                title={
                  item.myRsvp === 'CONFIRMED'
                    ? 'Leave Circle'
                    : item.myRsvp === 'WAITLIST'
                      ? 'Leave Waitlist'
                      : isFull
                        ? 'Join Waitlist'
                        : 'RSVP to Circle'
                }
                variant={isJoined ? 'outline' : 'primary'}
                onPress={() => void toggleRsvp(item)}
                style={{ marginTop: 14 }}
              />
              <CustomModal
        visible={errorModal !== null}
        title="Unable to complete action"
        message={errorModal || ''}
        icon="alert-circle-outline"
        destructive
        confirmText="Okay"
        cancelText={null}
        onConfirm={() => setErrorModal(null)}
        onClose={() => setErrorModal(null)}
      />
    </View>
          );
        }}
      />

      <Modal
        visible={createOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCreateOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setCreateOpen(false)}>
          <Pressable style={styles.modalCard} onPress={() => undefined}>
            <Text style={styles.modalTitle}>Host a Tea Circle (6 seats)</Text>
            <Input
              label="Circle Title *"
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. Saturday Morning SaaS Builders"
            />
            <Input
              label="Topic *"
              value={topic}
              onChangeText={setTopic}
              placeholder="e.g. Product & Growth"
            />
            <Input
              label="Area / Cafe *"
              value={area}
              onChangeText={setArea}
              placeholder="e.g. Jhamsikhel"
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button
                title="Cancel"
                variant="outline"
                onPress={() => setCreateOpen(false)}
                style={{ flex: 1 }}
              />
              <Button
                title="Create"
                loading={saving}
                onPress={handleCreate}
                style={{ flex: 1 }}
              />
              <CustomModal
        visible={errorModal !== null}
        title="Unable to complete action"
        message={errorModal || ''}
        icon="alert-circle-outline"
        destructive
        confirmText="Okay"
        cancelText={null}
        onConfirm={() => setErrorModal(null)}
        onClose={() => setErrorModal(null)}
      />
    </View>
          </Pressable>
        </Pressable>
      </Modal>
      <CustomModal
        visible={errorModal !== null}
        title="Unable to complete action"
        message={errorModal || ''}
        icon="alert-circle-outline"
        destructive
        confirmText="Okay"
        cancelText={null}
        onConfirm={() => setErrorModal(null)}
        onClose={() => setErrorModal(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    paddingHorizontal: SPACING.md,
    paddingTop: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerInner: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    gap: 12,
  },
  kicker: { fontFamily: FONTS.sansBold, fontSize: 10, letterSpacing: 1.2, color: COLORS.accent },
  pageTitle: { fontFamily: FONTS.displaySemiBold, fontSize: 22, color: COLORS.dark },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 12,
  },
  newBtnText: { fontFamily: FONTS.sansSemiBold, fontSize: 13, color: COLORS.surface },
  list: { padding: SPACING.md, paddingBottom: 80 },
  centered: { width: '100%', maxWidth: 600, alignSelf: 'center' },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 20,
    marginBottom: 14,
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  topicPill: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 11.5,
    color: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  seatsText: { fontFamily: FONTS.sansMedium, fontSize: 12, color: COLORS.textSecondary },
  title: { ...TYPOGRAPHY.h3, color: COLORS.dark, marginTop: 10 },
  hostRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, flexWrap: 'wrap' },
  hostNameLink: {
    ...TYPOGRAPHY.caption,
    fontFamily: FONTS.sansSemiBold,
    color: COLORS.primary,
  },
  meta: { ...TYPOGRAPHY.caption, color: COLORS.textSecondary, marginTop: 2 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(16,16,16,0.48)',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 20,
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
  },
  modalTitle: { ...TYPOGRAPHY.h3, color: COLORS.dark, marginBottom: 12 },
});
