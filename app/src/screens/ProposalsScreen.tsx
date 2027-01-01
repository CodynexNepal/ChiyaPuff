import React, { useCallback, useEffect, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { Avatar, Button, Card, EmptyState, Input } from '../components/UI';
import { CustomModal } from '../components/CustomModal';
import { CardListSkeleton } from '../components/Skeleton';
import { api } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useRealtimeStore } from '../store/realtimeStore';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { ProposalItem } from '../types';

const STATUS_STYLE: Record<string, { bg: string; text: string }> = {
  PENDING: { bg: COLORS.accentSoft, text: COLORS.accent },
  COUNTER_PROPOSED: { bg: COLORS.accentSoft, text: COLORS.accent },
  ACCEPTED: { bg: COLORS.successSoft, text: COLORS.success },
  CONFIRMED: { bg: COLORS.successSoft, text: COLORS.success },
  COMPLETED: { bg: COLORS.primarySoft, text: COLORS.primary },
  REJECTED: { bg: COLORS.errorSoft, text: COLORS.error },
  CANCELLED: { bg: COLORS.surfaceMuted, text: COLORS.textSecondary },
  EXPIRED: { bg: COLORS.surfaceMuted, text: COLORS.textSecondary },
};

export function ProposalsScreen({
  navigation,
}: {
  navigation?: { navigate: (s: string, p?: Record<string, unknown>) => void };
}) {
  const user = useAuthStore((s) => s.user);
  const [role, setRole] = useState<'received' | 'sent'>('received');
  const [proposals, setProposals] = useState<ProposalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [pendingAction, setPendingAction] = useState<{
    id: string;
    action: 'accept' | 'reject' | 'confirm' | 'cancel';
  } | null>(null);
  const [errorModal, setErrorModal] = useState<string | null>(null);
  const proposalsVersion = useRealtimeStore((s) => s.versions.proposals);

  const loadProposals = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else if (proposals.length === 0) setLoading(true);
    setLoadError(false);
    try {
      const res = await api.get('/proposals', { params: { role, limit: 30 } });
      setProposals(res.data.data || []);
    } catch {
      setLoadError(true);
      if (!isRefresh) setProposals([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [role, proposals.length]);

  useEffect(() => {
    void loadProposals();
  }, [loadProposals, proposalsVersion]);

  const handleAction = async (id: string, action: 'accept' | 'reject' | 'confirm' | 'cancel') => {
    setPendingAction({ id, action });
    try {
      await api.post(`/proposals/${id}/${action}`, {});
      await loadProposals();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error
          ?.message || 'Action failed';
      setErrorModal(msg);
    } finally {
      setPendingAction(null);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerInner}>
          <Text style={styles.kicker}>INVITATIONS</Text>
          <Text style={styles.pageTitle}>Tea Proposals</Text>

          <View style={styles.segmented}>
            {(['received', 'sent'] as const).map((tab) => {
              const active = role === tab;
              return (
                <TouchableOpacity
                  key={tab}
                  onPress={() => setRole(tab)}
                  style={[styles.segBtn, active && styles.segBtnActive]}
                >
                  <Text style={[styles.segText, active && { color: COLORS.surface }]}>
                    {tab === 'received' ? 'Received' : 'Sent'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>

      <FlatList
        data={proposals}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadProposals(true)} />}
        ListEmptyComponent={
          loading ? (
            <View style={styles.centeredWrap}>
              <CardListSkeleton count={3} />
            </View>
          ) : loadError ? (
            <View style={[styles.centeredWrap, styles.errorWrap]}>
              <EmptyState
                icon="cloud-offline-outline"
                title="Could not load proposals"
                subtitle="Check your internet connection and try again."
              />
              <Button
                title="Retry"
                onPress={() => void loadProposals()}
                style={styles.retryBtn}
              />
            </View>
          ) : (
            <View style={styles.centeredWrap}>
              <EmptyState
                icon="cafe-outline"
                title={`No ${role} proposals`}
                subtitle="Discover builders and invite someone for a meaningful cup of tea."
              />
            </View>
          )
        }
        renderItem={({ item }) => {
          const isSender = item.senderId === user?.id;
          const otherUserId = isSender ? item.recipientId : item.senderId;
          const otherProfile = isSender
            ? item.recipient?.profile
            : item.sender?.profile;
          const otherPerson = otherProfile?.fullName;
          const badge = STATUS_STYLE[item.status] || {
            bg: COLORS.surfaceMuted,
            text: COLORS.dark,
          };

          return (
            <View style={[styles.card, SHADOWS.sm]}>
              {/* Header: Avatar + Participant + Status Pill */}
              <View style={styles.cardTop}>
                <TouchableOpacity
                  style={styles.personTap}
                  activeOpacity={0.75}
                  onPress={() => {
                    if (otherUserId && navigation) {
                      navigation.navigate('UserProfile', { userId: otherUserId });
                    }
                  }}
                >
                  <Avatar name={otherPerson} uri={otherProfile?.avatarUrl} size={44} />
                  <View style={styles.personWrap}>
                    <Text style={styles.personName} numberOfLines={1}>
                      {isSender
                        ? `To ${otherPerson || 'Member'}`
                        : `From ${otherPerson || 'Member'}`}
                    </Text>
                    <Text style={styles.topicText} numberOfLines={1}>
                      {item.topic}
                    </Text>
                  </View>
                </TouchableOpacity>
                <View style={[styles.statusPill, { backgroundColor: badge.bg }]}>
                  <Text style={[styles.statusText, { color: badge.text }]}>
                    {item.status.replace('_', ' ')}
                  </Text>
                </View>
              </View>

              {/* Editorial Title */}
              <Text style={styles.title}>{item.title}</Text>

              {/* Personal Message */}
              {item.message ? <Text style={styles.message}>{item.message}</Text> : null}

              {/* Metadata */}
              <View style={styles.metaList}>
                <View style={styles.metaItem}>
                  <Ionicons name="calendar-outline" size={14} color={COLORS.textSecondary} />
                  <Text style={styles.metaText}>
                    {new Date(item.proposedDateTime).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: true,
                    })}{' '}
                    · {item.durationMinutes} min
                  </Text>
                </View>
                <View style={styles.metaItem}>
                  <Ionicons name="location-outline" size={14} color={COLORS.textSecondary} />
                  <Text style={styles.metaText}>{item.suggestedLocation}</Text>
                </View>
              </View>

              {/* Quick Map & Contact Pills */}
              {(item.locationMapUrl ||
                ((item.status === 'ACCEPTED' || item.status === 'CONFIRMED') &&
                  item.senderContact)) ? (
                <View style={styles.quickLinksRow}>
                  {item.locationMapUrl ? (
                    <TouchableOpacity
                      onPress={() => Linking.openURL(item.locationMapUrl!)}
                      style={styles.quickLinkPill}
                    >
                      <Ionicons name="map-outline" size={13} color={COLORS.accent} />
                      <Text style={styles.quickLinkText}>Open Map</Text>
                    </TouchableOpacity>
                  ) : null}
                  {(item.status === 'ACCEPTED' || item.status === 'CONFIRMED') &&
                  item.senderContact ? (
                    <TouchableOpacity
                      onPress={() => Linking.openURL(`tel:${item.senderContact}`)}
                      style={[styles.quickLinkPill, { backgroundColor: COLORS.successSoft }]}
                    >
                      <Ionicons name="call-outline" size={13} color={COLORS.success} />
                      <Text style={[styles.quickLinkText, { color: COLORS.success }]}>
                        {item.senderContact}
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ) : null}

              {/* Evenly Aligned Action Footer (max 2 buttons per row) */}
              {((item.status === 'PENDING' || item.status === 'COUNTER_PROPOSED') &&
                item.recipientId === user?.id) ||
              (item.status === 'PENDING' && item.senderId === user?.id) ||
              item.status === 'ACCEPTED' ? (
                <View style={styles.actions}>
                  {(item.status === 'PENDING' || item.status === 'COUNTER_PROPOSED') &&
                    item.recipientId === user?.id && (
                      <>
                        <Button
                          title="Accept"
                          loading={pendingAction?.id === item.id && pendingAction.action === 'accept'}
                          disabled={pendingAction?.id === item.id}
                          onPress={() => handleAction(item.id, 'accept')}
                          style={{ flex: 1, minHeight: 42 }}
                        />
                        <Button
                          title="Decline"
                          variant="outline"
                          loading={pendingAction?.id === item.id && pendingAction.action === 'reject'}
                          disabled={pendingAction?.id === item.id}
                          onPress={() => handleAction(item.id, 'reject')}
                          style={{ flex: 1, minHeight: 42 }}
                        />
                      </>
                    )}

                  {item.status === 'PENDING' && item.senderId === user?.id && (
                    <Button
                      title="Cancel Proposal"
                      variant="soft"
                      loading={pendingAction?.id === item.id && pendingAction.action === 'cancel'}
                      disabled={pendingAction?.id === item.id}
                      onPress={() => handleAction(item.id, 'cancel')}
                      style={{ flex: 1, minHeight: 42 }}
                    />
                  )}

                  {item.status === 'ACCEPTED' && (
                    <>
                      <Button
                        title="Confirm Meetup"
                        loading={pendingAction?.id === item.id && pendingAction.action === 'confirm'}
                        disabled={pendingAction?.id === item.id}
                        onPress={() => handleAction(item.id, 'confirm')}
                        style={{ flex: 1.4, minHeight: 42 }}
                      />
                      <Button
                        title="Cancel"
                        variant="soft"
                        loading={pendingAction?.id === item.id && pendingAction.action === 'cancel'}
                        disabled={pendingAction?.id === item.id}
                        onPress={() => handleAction(item.id, 'cancel')}
                        style={{ flex: 1, minHeight: 42 }}
                      />
                    </>
                  )}
                </View>
              ) : null}
            </View>
          );
        }}
      />

      <CustomModal
        visible={errorModal !== null}
        title="Unable to update proposal"
        message={errorModal || ''}
        icon="alert-circle-outline"
        confirmText="Okay"
        cancelText={null}
        destructive
        onConfirm={() => setErrorModal(null)}
        onClose={() => setErrorModal(null)}
      />
    </View>
  );
}

const TOPIC_PRESETS = [
  'Startups & Entrepreneurship',
  'FinTech & Payments',
  'SaaS & Product',
  'AI & Engineering',
  'Design & Brand',
  'Angel Investing',
];

const DAY_PRESETS = [
  { label: 'Today', days: 0 },
  { label: 'Tomorrow', days: 1 },
  { label: 'In 2 days', days: 2 },
  { label: 'Custom', days: -1 },
];

const TIME_SLOTS: Array<{ label: string; value: string }> = [
  { label: '10:00 AM', value: '10:00' },
  { label: '1:00 PM', value: '13:00' },
  { label: '4:00 PM', value: '16:00' },
  { label: '6:00 PM', value: '18:00' },
  { label: 'Custom', value: 'Custom' },
];

const DURATION_PRESETS = [30, 45, 60, 90];

function formatDateInput(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function defaultTomorrowDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return formatDateInput(d);
}

function defaultNextTime12h(): { time: string; period: 'AM' | 'PM' } {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  const mins = d.getMinutes() < 30 ? 30 : 0;
  if (mins === 0) d.setHours(d.getHours() + 1);
  const h24 = d.getHours();
  const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return {
    time: `${h12}:${String(mins).padStart(2, '0')}`,
    period,
  };
}

export function CreateProposalScreen({
  route,
  navigation,
}: {
  route?: {
    params?: {
      recipientId: string;
      recipientName: string;
      problemId?: string;
      prefillTitle?: string;
      prefillTopic?: string;
      prefillMessage?: string;
    };
  };
  navigation?: { goBack: () => void };
}) {
  const {
    recipientId = '',
    recipientName = 'Member',
    problemId,
    prefillTitle = '',
    prefillTopic = 'Startups & Entrepreneurship',
    prefillMessage = '',
  } = route?.params ?? {};
  const [title, setTitle] = useState(prefillTitle);
  const [topic, setTopic] = useState(prefillTopic);
  const [message, setMessage] = useState(prefillMessage);
  const [suggestedLocation, setSuggestedLocation] = useState('');
  const [locationMapUrl, setLocationMapUrl] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [senderContact, setSenderContact] = useState('');
  const [agenda, setAgenda] = useState('');
  const [selectedDayPreset, setSelectedDayPreset] = useState<number>(1);
  const [customDate, setCustomDate] = useState(defaultTomorrowDate);
  const initialTime = defaultNextTime12h();
  const [selectedTimeSlot, setSelectedTimeSlot] = useState<string>('Custom');
  const [customTime, setCustomTime] = useState(initialTime.time);
  const [amPm, setAmPm] = useState<'AM' | 'PM'>(initialTime.period);
  const [durationMinutes, setDurationMinutes] = useState<number>(45);
  const [customDurationMode, setCustomDurationMode] = useState(false);
  const [customDurationText, setCustomDurationText] = useState('45');
  const [loading, setLoading] = useState(false);
  const [modalState, setModalState] = useState<{
    title: string;
    message: string;
    success?: boolean;
  } | null>(null);

  const handlePinGps = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      setModalState({
        title: 'Location permission needed',
        message: 'Allow location access to attach your exact GPS pin, or paste a Google Maps URL below.',
      });
      return;
    }
    const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    const lat = Number(loc.coords.latitude.toFixed(6));
    const lng = Number(loc.coords.longitude.toFixed(6));
    setCoords({ lat, lng });
    setLocationMapUrl(`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`);
  };

  const getAmPm = (): 'AM' | 'PM' => {
    if (selectedTimeSlot !== 'Custom') {
      const h = Number(selectedTimeSlot.split(':')[0] || 0);
      return h >= 12 ? 'PM' : 'AM';
    }
    return amPm;
  };

  const toggleAmPm = (period: 'AM' | 'PM') => {
    setSelectedTimeSlot('Custom');
    setAmPm(period);
  };

  const parseTo24h = (timeStr: string, period: 'AM' | 'PM'): { h: number; m: number } | null => {
    const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(timeStr.trim());
    if (!match) return null;
    let h = Number(match[1]);
    const m = Number(match[2]);
    if (h <= 12) {
      if (period === 'AM' && h === 12) h = 0;
      else if (period === 'PM' && h < 12) h += 12;
    }
    return { h, m };
  };

  const shiftTimeBy = (deltaMinutes: number) => {
    const current =
      selectedTimeSlot === 'Custom'
        ? parseTo24h(customTime, amPm)
        : parseTo24h(selectedTimeSlot, Number(selectedTimeSlot.split(':')[0] || 0) >= 12 ? 'PM' : 'AM');
    const total = current ? current.h * 60 + current.m + deltaMinutes : 16 * 60 + deltaMinutes;
    const wrapped = ((total % 1440) + 1440) % 1440;
    const h24 = Math.floor(wrapped / 60);
    const mm = String(wrapped % 60).padStart(2, '0');
    const nextPeriod: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    setSelectedTimeSlot('Custom');
    setCustomTime(`${h12}:${mm}`);
    setAmPm(nextPeriod);
  };

  const resolveProposedDate = (): Date | null => {
    const parsed =
      selectedTimeSlot === 'Custom'
        ? parseTo24h(customTime, amPm)
        : (() => {
            const parts = selectedTimeSlot.split(':');
            return { h: Number(parts[0]), m: Number(parts[1]) };
          })();
    if (!parsed) return null;
    const hours = parsed.h;
    const minutes = parsed.m;

    let target: Date;
    if (selectedDayPreset >= 0) {
      target = new Date();
      target.setDate(target.getDate() + selectedDayPreset);
    } else {
      const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(customDate.trim());
      if (!dateMatch) return null;
      target = new Date(
        Number(dateMatch[1]),
        Number(dateMatch[2]) - 1,
        Number(dateMatch[3]),
      );
      if (Number.isNaN(target.getTime())) return null;
    }

    target.setHours(hours, minutes, 0, 0);
    return target;
  };

  const handleSubmit = async () => {
    const resolvedLocation =
      suggestedLocation.trim() ||
      (coords
        ? `Pinned GPS (${coords.lat}, ${coords.lng})`
        : locationMapUrl.trim()
          ? 'Pinned Map Location'
          : '');

    const missing: string[] = [];
    if (!title.trim()) missing.push('Title');
    if (!resolvedLocation) missing.push('Public Location or Map Pin/URL');
    if (!message.trim()) missing.push('Personal Message');

    if (missing.length > 0) {
      setModalState({
        title: 'Missing required fields',
        message: `Please fill: ${missing.join(', ')}.`,
      });
      return;
    }

    const proposedDate = resolveProposedDate();
    if (!proposedDate || proposedDate.getTime() <= Date.now()) {
      setModalState({
        title: 'Invalid date or time',
        message: 'Please choose a future date (YYYY-MM-DD) and time (HH:MM in 24h format).',
      });
      return;
    }

    const finalDuration = customDurationMode
      ? parseInt(customDurationText, 10)
      : durationMinutes;
    if (!finalDuration || finalDuration < 15 || finalDuration > 240) {
      setModalState({
        title: 'Invalid duration',
        message: 'Duration must be between 15 and 240 minutes.',
      });
      return;
    }

    setLoading(true);
    try {
      await api.post('/proposals', {
        recipientId,
        title: title.trim(),
        topic: topic.trim() || 'General',
        message: message.trim(),
        suggestedLocation: resolvedLocation,
        ...(coords ? { locationLat: coords.lat, locationLng: coords.lng } : {}),
        ...(locationMapUrl.trim() ? { locationMapUrl: locationMapUrl.trim() } : {}),
        ...(senderContact.trim() ? { senderContact: senderContact.trim() } : {}),
        agenda: agenda.trim() || undefined,
        proposedDateTime: proposedDate.toISOString(),
        durationMinutes: finalDuration,
        problemId,
      });
      setModalState({
        title: 'Tea Proposal Sent',
        message: `Your invitation was sent to ${recipientName}. We will notify you when they respond.`,
        success: true,
      });
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error
          ?.message || 'Could not send proposal';
      setModalState({
        title: 'Could not send proposal',
        message: msg,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior="padding">
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ padding: SPACING.md, paddingBottom: 60 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.centeredWrap}>
      {/* Recipient Hero Card */}
      <Card style={styles.inviteHero}>
        <View style={styles.inviteHeroRow}>
          <Avatar name={recipientName} size={50} />
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.kicker}>TEA INVITATION</Text>
            <Text style={styles.inviteTitle} numberOfLines={1}>
              Meet {recipientName}
            </Text>
          </View>
        </View>
        <View style={styles.safetyTipBox}>
          <Ionicons name="shield-checkmark-outline" size={15} color={COLORS.success} />
          <Text style={styles.safetyTipText}>
            Always meet at public cafes or coworking spaces.
          </Text>
        </View>
      </Card>

      {/* Section 1: Topic & Title */}
      <Card>
        <Text style={styles.sectionLabel}>1. WHAT TO DISCUSS</Text>
        <Input
          label="Proposal Title *"
          value={title}
          onChangeText={setTitle}
          placeholder="e.g. Fintech & Payments in Nepal"
        />
        <Text style={styles.fieldLabel}>Topic</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.presetRow}
        >
          {TOPIC_PRESETS.map((preset) => {
            const active = topic === preset;
            return (
              <TouchableOpacity
                key={preset}
                onPress={() => setTopic(preset)}
                style={[styles.presetChip, active && styles.presetChipActive]}
              >
                <Text style={[styles.presetChipText, active && { color: COLORS.surface }]}>
                  {preset}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </Card>

      {/* Section 2: Date & Duration */}
      <Card>
        <Text style={styles.sectionLabel}>2. WHEN &amp; DURATION</Text>
        <Text style={styles.fieldLabel}>Day</Text>
        <View style={styles.chipWrap}>
          {DAY_PRESETS.map((preset) => {
            const active = selectedDayPreset === preset.days;
            return (
              <TouchableOpacity
                key={preset.label}
                onPress={() => setSelectedDayPreset(preset.days)}
                style={[styles.presetChip, active && styles.presetChipActive]}
              >
                <Text style={[styles.presetChipText, active && { color: COLORS.surface }]}>
                  {preset.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {selectedDayPreset === -1 ? (
          <Input
            label="Custom Date (YYYY-MM-DD)"
            value={customDate}
            onChangeText={setCustomDate}
            placeholder="2026-12-31"
          />
        ) : null}

        <Text style={[styles.fieldLabel, { marginTop: 10 }]}>Time</Text>
        <View style={styles.chipWrap}>
          {TIME_SLOTS.map((slot) => {
            const active = selectedTimeSlot === slot.value;
            return (
              <TouchableOpacity
                key={slot.value}
                onPress={() => {
                  setSelectedTimeSlot(slot.value);
                  if (slot.value !== 'Custom') {
                    const [hStr, mStr] = slot.value.split(':');
                    const h24 = Number(hStr);
                    const nextPeriod: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
                    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
                    setCustomTime(`${h12}:${mStr}`);
                    setAmPm(nextPeriod);
                  }
                }}
                style={[styles.presetChip, active && styles.presetChipActive]}
              >
                <Text style={[styles.presetChipText, active && { color: COLORS.surface }]}>
                  {slot.label}
                </Text>
              </TouchableOpacity>
            );
          })}
          <TouchableOpacity
            onPress={() => shiftTimeBy(-15)}
            style={styles.presetChip}
          >
            <Text style={styles.presetChipText}>-15m</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => shiftTimeBy(15)}
            style={styles.presetChip}
          >
            <Text style={styles.presetChipText}>+15m</Text>
          </TouchableOpacity>
        </View>

        {selectedTimeSlot === 'Custom' ? (
          <View style={{ marginTop: 6 }}>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
              {(['AM', 'PM'] as const).map((period) => {
                const active = getAmPm() === period;
                return (
                  <TouchableOpacity
                    key={period}
                    onPress={() => toggleAmPm(period)}
                    style={[styles.presetChip, active && styles.presetChipActive]}
                  >
                    <Text style={[styles.presetChipText, active && { color: COLORS.surface }]}>
                      {period}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <Input
              label="Time (12h HH:MM)"
              value={customTime}
              onChangeText={setCustomTime}
              placeholder="4:30"
            />
          </View>
        ) : null}

        {(() => {
          const previewDate = resolveProposedDate();
          const previewDuration = customDurationMode
            ? parseInt(customDurationText, 10) || durationMinutes
            : durationMinutes;
          return previewDate ? (
            <View style={styles.schedulePreview}>
              <Ionicons name="time-outline" size={15} color={COLORS.primary} />
              <Text style={styles.schedulePreviewText}>
                {previewDate.toLocaleString([], {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: true,
                })}{' '}
                · {previewDuration} min
              </Text>
            </View>
          ) : null;
        })()}

        <Text style={[styles.fieldLabel, { marginTop: 10 }]}>Duration</Text>
        <View style={styles.chipWrap}>
          {DURATION_PRESETS.map((mins) => {
            const active = !customDurationMode && durationMinutes === mins;
            return (
              <TouchableOpacity
                key={mins}
                onPress={() => {
                  setCustomDurationMode(false);
                  setDurationMinutes(mins);
                }}
                style={[styles.presetChip, active && styles.presetChipActive]}
              >
                <Text style={[styles.presetChipText, active && { color: COLORS.surface }]}>
                  {mins} min
                </Text>
              </TouchableOpacity>
            );
          })}
          <TouchableOpacity
            onPress={() => setCustomDurationMode(true)}
            style={[styles.presetChip, customDurationMode && styles.presetChipActive]}
          >
            <Text style={[styles.presetChipText, customDurationMode && { color: COLORS.surface }]}>
              Custom
            </Text>
          </TouchableOpacity>
        </View>

        {customDurationMode ? (
          <Input
            label="Custom Duration (minutes)"
            value={customDurationText}
            onChangeText={setCustomDurationText}
            keyboardType="number-pad"
            placeholder="45"
          />
        ) : null}
      </Card>

      {/* Section 3: Location & Contact */}
      <Card>
        <Text style={styles.sectionLabel}>3. WHERE TO MEET &amp; CONTACT</Text>
        <Input
          label="Public Cafe / Venue *"
          value={suggestedLocation}
          onChangeText={setSuggestedLocation}
          placeholder="Himalayan Java, Jhamsikhel"
        />
        <Button
          title={coords ? `GPS Pin Attached (${coords.lat}, ${coords.lng})` : 'Pin Current GPS Location'}
          icon="locate-outline"
          variant="soft"
          onPress={handlePinGps}
          style={{ marginBottom: 14, minHeight: 42 }}
        />
        <Input
          label="Google Maps / Exact Map URL (optional)"
          value={locationMapUrl}
          onChangeText={setLocationMapUrl}
          autoCapitalize="none"
          keyboardType="url"
          placeholder="https://maps.google.com/?q=..."
        />
        <Input
          label="Your Phone Number (shared after acceptance)"
          value={senderContact}
          onChangeText={setSenderContact}
          keyboardType="phone-pad"
          placeholder="+977 98XXXXXXXX"
        />
      </Card>

      {/* Section 4: Message & Agenda */}
      <Card>
        <Text style={styles.sectionLabel}>4. PERSONAL NOTE</Text>
        <Input
          label="Message *"
          value={message}
          onChangeText={setMessage}
          multiline
          placeholder="Would love to grab tea and exchange ideas on..."
        />
        <Input
          label="Discussion Agenda (optional)"
          value={agenda}
          onChangeText={setAgenda}
          multiline
          placeholder="15m intros · 20m ideas · 10m next steps"
        />
      </Card>

      <Button
        title="Send Tea Proposal"
        icon="cafe-outline"
        onPress={handleSubmit}
        loading={loading}
        style={{ minHeight: 52 }}
      />
        </View>
      </ScrollView>

      <CustomModal
        visible={modalState !== null}
        title={modalState?.title || ''}
        message={modalState?.message || ''}
        icon={modalState?.success ? 'cafe-outline' : 'alert-circle-outline'}
        confirmText={modalState?.success ? 'Done' : 'Got it'}
        cancelText={null}
        destructive={!modalState?.success}
        onConfirm={() => {
          const wasSuccess = modalState?.success;
          setModalState(null);
          if (wasSuccess) navigation?.goBack();
        }}
        onClose={() => {
          const wasSuccess = modalState?.success;
          setModalState(null);
          if (wasSuccess) navigation?.goBack();
        }}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    paddingHorizontal: SPACING.md,
    paddingTop: 12,
    paddingBottom: 8,
  },
  headerInner: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  kicker: {
    fontFamily: FONTS.sansBold,
    fontSize: 10,
    letterSpacing: 1.2,
    color: COLORS.accent,
    marginBottom: 2,
  },
  pageTitle: {
    fontFamily: FONTS.displaySemiBold,
    fontSize: 22,
    lineHeight: 28,
    color: COLORS.dark,
    marginBottom: 12,
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 4,
  },
  segBtn: { flex: 1, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  segBtnActive: { backgroundColor: COLORS.primary },
  segText: { fontFamily: FONTS.sansSemiBold, fontSize: 13, color: COLORS.dark },
  list: { paddingHorizontal: SPACING.md, paddingBottom: 110 },
  centeredWrap: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  errorWrap: {
    alignItems: 'center',
  },
  retryBtn: {
    minWidth: 120,
    marginTop: 12,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 20,
    marginTop: 12,
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  personTap: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
  personWrap: { flex: 1, minWidth: 0, justifyContent: 'center', gap: 2 },
  personName: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 15,
    lineHeight: 20,
    color: COLORS.dark,
  },
  topicText: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12.5,
    lineHeight: 17,
    color: COLORS.textSecondary,
  },
  statusPill: {
    flexShrink: 0,
    alignSelf: 'flex-start',
    marginTop: 2,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  statusText: { fontFamily: FONTS.sansBold, fontSize: 10.5, letterSpacing: 0.4 },
  title: {
    fontFamily: FONTS.displaySemiBold,
    fontSize: 18,
    lineHeight: 24,
    color: COLORS.dark,
    marginTop: 14,
  },
  message: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
    lineHeight: 21,
    marginTop: 6,
  },
  metaList: {
    marginTop: 14,
    gap: 6,
  },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metaText: { flex: 1, fontFamily: FONTS.sansMedium, fontSize: 13, color: COLORS.dark },
  quickLinksRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  quickLinkPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: COLORS.accentSoft,
  },
  quickLinkText: { fontFamily: FONTS.sansSemiBold, fontSize: 12, color: COLORS.accent },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  headerTitle: { ...TYPOGRAPHY.h1, color: COLORS.dark, marginBottom: 10 },
  inviteHero: { marginBottom: 12 },
  inviteHeroRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  inviteTitle: { ...TYPOGRAPHY.h1, color: COLORS.dark, marginTop: 2 },
  sectionLabel: {
    fontFamily: FONTS.sansBold,
    fontSize: 11,
    letterSpacing: 0.9,
    color: COLORS.accent,
    marginBottom: 12,
  },
  fieldLabel: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    color: COLORS.dark,
    marginBottom: 8,
  },
  presetRow: { gap: 8, paddingBottom: 4 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetChip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
  },
  presetChipActive: { backgroundColor: COLORS.primary },
  presetChipText: { fontFamily: FONTS.sansSemiBold, fontSize: 12.5, color: COLORS.dark },
  safetyTipBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.successSoft,
    padding: 10,
    borderRadius: RADIUS.md,
  },
  safetyTipText: { flex: 1, fontFamily: FONTS.sansMedium, fontSize: 12, color: COLORS.success },
  schedulePreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    marginBottom: 4,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primarySoft,
  },
  schedulePreviewText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    color: COLORS.primary,
  },
});
