import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Linking,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Calendar from 'expo-calendar';
import { Ionicons } from '@expo/vector-icons';
import { Avatar, Button, EmptyState } from '../components/UI';
import { CustomModal } from '../components/CustomModal';
import { CardListSkeleton } from '../components/Skeleton';
import { api } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useRealtimeStore } from '../store/realtimeStore';
import { COLORS, FONTS, RADIUS, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { MeetupItem } from '../types';

const STATUS_COLORS: Record<string, { bg: string; text: string }> = {
  SCHEDULED: { bg: COLORS.successSoft, text: COLORS.success },
  RESCHEDULED: { bg: COLORS.accentSoft, text: COLORS.accent },
  COMPLETED: { bg: COLORS.primarySoft, text: COLORS.primary },
  CANCELLED: { bg: COLORS.errorSoft, text: COLORS.error },
};

export function MeetupsScreen() {
  const me = useAuthStore((s) => s.user);
  const [filter, setFilter] = useState<'upcoming' | 'past'>('upcoming');
  const [meetups, setMeetups] = useState<MeetupItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [addingCalendarId, setAddingCalendarId] = useState<string | null>(null);
  const [modalState, setModalState] = useState<{
    title: string;
    message: string;
    icon?: keyof typeof Ionicons.glyphMap;
    destructive?: boolean;
  } | null>(null);
  const meetupsVersion = useRealtimeStore((s) => s.versions.meetups);

  const loadMeetups = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else if (meetups.length === 0) setLoading(true);
    try {
      const res = await api.get('/meetups', { params: { limit: 40 } });
      setMeetups(res.data.data);
    } catch {
      setMeetups([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [meetups.length]);

  useEffect(() => {
    void loadMeetups();
  }, [loadMeetups, meetupsVersion]);

  const filteredMeetups = useMemo(() => {
    if (filter === 'upcoming') {
      return meetups.filter(
        (m) => m.status === 'SCHEDULED' || m.status === 'RESCHEDULED',
      );
    }
    return meetups.filter(
      (m) => m.status === 'COMPLETED' || m.status === 'CANCELLED',
    );
  }, [meetups, filter]);

  const confirmAttendance = async (id: string) => {
    setConfirmingId(id);
    try {
      const { data } = await api.post(`/meetups/${id}/confirm-attendance`, { attended: true });
      const updated = data?.data;
      if (updated?.id) {
        setMeetups((prev) =>
          prev.map((m) =>
            m.id === id
              ? {
                  ...m,
                  status: updated.status ?? m.status,
                  confirmations: updated.confirmations ?? m.confirmations,
                  participants: updated.participants?.[0]?.user
                    ? updated.participants
                    : m.participants,
                }
              : m,
          ),
        );
      }
      setModalState({
        title: 'Attendance Confirmed',
        message: 'Thank you for confirming your Chiya meetup.',
        icon: 'checkmark-circle-outline',
      });
      await loadMeetups(true);
    } catch {
      setModalState({
        title: 'Unable to confirm',
        message: 'Could not confirm attendance right now. Please try again.',
        icon: 'alert-circle-outline',
        destructive: true,
      });
    } finally {
      setConfirmingId(null);
    }
  };

  const addToCalendar = async (meetup: MeetupItem) => {
    if (Platform.OS === 'web') {
      setModalState({
        title: 'Mobile device required',
        message: 'Calendar saving is available on Android and iOS devices.',
        icon: 'calendar-outline',
      });
      return;
    }

    setAddingCalendarId(meetup.id);
    const startDate = new Date(meetup.scheduledAt);
    const duration = meetup.durationMinutes || 45;
    const endDate = new Date(startDate.getTime() + duration * 60000);
    const eventTitle = `Chiya Puff: ${meetup.title}`;
    const eventNotes = meetup.agenda || meetup.topic || '';

    try {
      const { status } = await Calendar.requestCalendarPermissions();
      if (status !== 'granted') {
        setModalState({
          title: 'Calendar permission needed',
          message: 'Allow calendar access in device settings to save this meetup.',
          icon: 'calendar-outline',
        });
        return;
      }

      const calendars = await Calendar.getCalendars(Calendar.EntityTypes.EVENT);
      let writableCal =
        calendars.find((c) => c.allowsModifications && c.isPrimary) ||
        calendars.find((c) => c.allowsModifications);

      if (!writableCal) {
        const defaultSource =
          Platform.OS === 'ios'
            ? Calendar.getSourcesSync().find((s) => s.type === Calendar.SourceType.LOCAL) ||
              Calendar.getSourcesSync()[0]
            : {
                isLocalAccount: true,
                name: 'Chiya Puff',
                type: Calendar.SourceType.LOCAL,
              };

        if (defaultSource) {
          writableCal = await Calendar.createCalendar({
            title: 'Chiya Puff',
            color: COLORS.primary,
            entityType: Calendar.EntityTypes.EVENT,
            source: defaultSource,
            name: 'Chiya Puff',
            ownerAccount: 'personal',
            accessLevel: Calendar.CalendarAccessLevel.OWNER,
          });
        }
      }

      if (writableCal) {
        const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
        await writableCal.createEvent({
          title: eventTitle,
          location: meetup.location,
          notes: eventNotes,
          startDate,
          endDate,
          timeZone,
          alarms: [{ relativeOffset: -30, method: Calendar.AlarmMethod.ALERT }],
        });
        setModalState({
          title: 'Saved to Calendar',
          message: `"${meetup.title}" has been added to your calendar.`,
          icon: 'calendar-outline',
        });
        return;
      }

      throw new Error('No writable calendar available');
    } catch {
      const toGCalStamp = (d: Date) =>
        d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
      const gcalUrl =
        `https://calendar.google.com/calendar/render?action=TEMPLATE` +
        `&text=${encodeURIComponent(eventTitle)}` +
        `&dates=${toGCalStamp(startDate)}/${toGCalStamp(endDate)}` +
        `&location=${encodeURIComponent(meetup.location || '')}` +
        `&details=${encodeURIComponent(eventNotes)}`;

      const canOpen = await Linking.canOpenURL(gcalUrl);
      if (canOpen) {
        await Linking.openURL(gcalUrl);
      } else {
        setModalState({
          title: 'Calendar error',
          message: 'Could not add this meetup to your calendar.',
          icon: 'alert-circle-outline',
          destructive: true,
        });
      }
    } finally {
      setAddingCalendarId(null);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.kicker}>SCHEDULE</Text>
        <Text style={styles.pageTitle}>Confirmed Meetups</Text>

        <View style={styles.segmented}>
          {(['upcoming', 'past'] as const).map((tab) => {
            const active = filter === tab;
            return (
              <TouchableOpacity
                key={tab}
                onPress={() => setFilter(tab)}
                style={[styles.segBtn, active && styles.segBtnActive]}
              >
                <Text style={[styles.segText, active && { color: COLORS.surface }]}>
                  {tab === 'upcoming' ? 'Upcoming' : 'Past & Cancelled'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <FlatList
        data={filteredMeetups}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadMeetups(true)} />
        }
        ListEmptyComponent={
          loading ? (
            <CardListSkeleton count={3} />
          ) : (
            <EmptyState
              icon="calendar-outline"
              title={filter === 'upcoming' ? 'No upcoming meetups' : 'No past meetups yet'}
              subtitle={
                filter === 'upcoming'
                  ? 'Once both participants confirm a Chiya Proposal, your meetup pass appears here.'
                  : 'Completed or cancelled meetups will show up here.'
              }
            />
          )
        }
        renderItem={({ item }) => {
          const dt = new Date(item.scheduledAt);
          const month = dt.toLocaleString('en-US', { month: 'short' }).toUpperCase();
          const day = dt.getDate();
          const badge = STATUS_COLORS[item.status] || {
            bg: COLORS.surfaceMuted,
            text: COLORS.dark,
          };
          const iConfirmed = (item.confirmations || []).some(
            (c) => c.userId === me?.id && c.attended,
          );
          const canConfirm =
            (item.status === 'SCHEDULED' || item.status === 'RESCHEDULED') && !iConfirmed;

          return (
            <View style={styles.passCard}>
              {/* Top Pass Header */}
              <View style={styles.passTop}>
                <View style={styles.dateBox}>
                  <Text style={styles.dateMonth}>{month}</Text>
                  <Text style={styles.dateDay}>{day}</Text>
                </View>

                <View style={styles.titleCol}>
                  <View style={styles.statusRow}>
                    <Text style={styles.topicLabel} numberOfLines={1}>
                      {item.topic}
                    </Text>
                    <View style={[styles.statusPill, { backgroundColor: badge.bg }]}>
                      <Text style={[styles.statusText, { color: badge.text }]}>
                        {item.status}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.title} numberOfLines={2}>
                    {item.title}
                  </Text>
                </View>
              </View>

              {/* Aligned Time & Location */}
              <View style={styles.detailsList}>
                <View style={styles.metaRow}>
                  <View style={styles.iconCol}>
                    <Ionicons name="time-outline" size={14} color={COLORS.textSecondary} />
                  </View>
                  <Text style={styles.meta}>
                    {dt.toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: true,
                    })}{' '}
                    ·{' '}
                    {item.durationMinutes} min
                  </Text>
                </View>

                <View style={styles.metaRow}>
                  <View style={styles.iconCol}>
                    <Ionicons name="location-outline" size={14} color={COLORS.textSecondary} />
                  </View>
                  <Text style={styles.meta} numberOfLines={2}>
                    {item.location}
                  </Text>
                </View>

                {item.locationMapUrl ? (
                  <TouchableOpacity
                    onPress={() => Linking.openURL(item.locationMapUrl!)}
                    style={styles.mapPill}
                  >
                    <Ionicons name="map-outline" size={13} color={COLORS.accent} />
                    <Text style={styles.mapPillText}>Open Exact Map Pin</Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              {/* Participants Strip */}
              <View style={styles.participantsBar}>
                <View style={styles.avatarStack}>
                  {(item.participants || []).slice(0, 2).map((p, idx) => (
                    <View key={p.userId} style={idx > 0 ? { marginLeft: -8 } : undefined}>
                      <Avatar name={p.user?.profile?.fullName} size={28} />
                    </View>
                  ))}
                </View>
                <Text style={styles.participantsText} numberOfLines={1}>
                  {(item.participants || [])
                    .map((p) => p.user?.profile?.fullName || 'Member')
                    .join(' & ')}
                </Text>
                {iConfirmed ? (
                  <View style={styles.confirmedTag}>
                    <Ionicons name="checkmark" size={12} color={COLORS.success} />
                    <Text style={styles.confirmedTagText}>You confirmed</Text>
                  </View>
                ) : null}
              </View>

              {/* Balanced Action Footer */}
              {item.status !== 'CANCELLED' ? (
                <View style={styles.actions}>
                  <Button
                    title="Add Calendar"
                    icon="calendar-outline"
                    variant="outline"
                    loading={addingCalendarId === item.id}
                    disabled={addingCalendarId === item.id || confirmingId === item.id}
                    onPress={() => addToCalendar(item)}
                    style={styles.actionBtn}
                  />
                  {canConfirm ? (
                    <Button
                      title="Confirm Meetup"
                      icon="checkmark-circle-outline"
                      loading={confirmingId === item.id}
                      disabled={confirmingId === item.id || addingCalendarId === item.id}
                      onPress={() => confirmAttendance(item.id)}
                      style={styles.actionBtn}
                    />
                  ) : null}
                </View>
              ) : null}
            </View>
          );
        }}
      />

      <CustomModal
        visible={modalState !== null}
        title={modalState?.title || ''}
        message={modalState?.message || ''}
        icon={modalState?.icon || 'information-circle-outline'}
        confirmText="Okay"
        cancelText={null}
        destructive={modalState?.destructive}
        onConfirm={() => setModalState(null)}
        onClose={() => setModalState(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: { paddingHorizontal: SPACING.md, paddingTop: 6, paddingBottom: 8 },
  kicker: { fontFamily: FONTS.sansBold, fontSize: 11, letterSpacing: 1, color: COLORS.accent },
  pageTitle: { ...TYPOGRAPHY.h1, color: COLORS.dark, marginTop: 4, marginBottom: 12 },
  segmented: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 4,
  },
  segBtn: { flex: 1, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  segBtnActive: { backgroundColor: COLORS.dark },
  segText: { fontFamily: FONTS.sansSemiBold, fontSize: 13, color: COLORS.dark },
  list: { paddingHorizontal: SPACING.md, paddingBottom: 110 },
  passCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    marginTop: 12,
  },
  passTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  dateBox: {
    width: 54,
    height: 60,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateMonth: { fontFamily: FONTS.sansBold, fontSize: 10, color: '#DDD3C9', letterSpacing: 0.7 },
  dateDay: { fontFamily: FONTS.displayBold, fontSize: 22, color: COLORS.surface, marginTop: 1 },
  titleCol: { flex: 1, minWidth: 0 },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 4,
  },
  topicLabel: {
    flex: 1,
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  statusPill: {
    flexShrink: 0,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  statusText: { fontFamily: FONTS.sansBold, fontSize: 10, letterSpacing: 0.4 },
  title: {
    fontFamily: FONTS.displaySemiBold,
    fontSize: 18,
    lineHeight: 24,
    color: COLORS.dark,
  },
  detailsList: { marginTop: 14, gap: 6 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  iconCol: { width: 18, alignItems: 'center' },
  meta: { flex: 1, ...TYPOGRAPHY.caption, color: COLORS.textSecondary },
  mapPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.accentSoft,
  },
  mapPillText: { fontFamily: FONTS.sansSemiBold, fontSize: 12, color: COLORS.accent },
  participantsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  avatarStack: { flexDirection: 'row', alignItems: 'center' },
  participantsText: {
    flex: 1,
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    color: COLORS.dark,
  },
  confirmedTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.successSoft,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  confirmedTagText: { fontFamily: FONTS.sansSemiBold, fontSize: 11, color: COLORS.success },
  actions: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
    marginTop: 14,
  },
  actionBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    paddingHorizontal: 10,
  },
});
