import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { PermissionModal } from '../components/PermissionModal';
import { PaginationBar } from '../components/PaginationBar';
import { PresenceBadge } from '../components/PresenceBadge';
import { EmptyState } from '../components/UI';
import { CardListSkeleton } from '../components/Skeleton';
import { api, resolveMediaUrl } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useRealtimeStore } from '../store/realtimeStore';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { UserProfile } from '../types';

const QUICK_FILTERS = ['All', 'Kathmandu', 'Startups', 'FinTech', 'SaaS', 'Design'];

export function DiscoverScreen({
  navigation,
}: {
  navigation: { navigate: (screen: string, params?: Record<string, unknown>) => void };
}) {
  const me = useAuthStore((s) => s.user);
  const [people, setPeople] = useState<UserProfile[]>([]);
  const [q, setQ] = useState('');
  const [activeChip, setActiveChip] = useState('All');
  const [nearby, setNearby] = useState(false);
  const [nearbyCoords, setNearbyCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locatingNearby, setLocatingNearby] = useState(false);
  const [locationPrompt, setLocationPrompt] = useState<'explain' | 'denied' | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState<number | undefined>(undefined);
  const [followingId, setFollowingId] = useState<string | null>(null);
  const listRef = useRef<FlatList<UserProfile>>(null);
  const discoverVersion = useRealtimeStore((s) => s.versions.discover);

  const loadPeople = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const chipQuery = activeChip !== 'All' ? activeChip : undefined;
      const res = await api.get('/discover', {
        params: {
          ...(q.trim() ? { q: q.trim() } : chipQuery ? { q: chipQuery } : {}),
          ...(nearby ? { nearby: 'true' } : {}),
          ...(nearby && nearbyCoords ? { lat: nearbyCoords.lat, lng: nearbyCoords.lng } : {}),
          page,
          limit: 10,
        },
      });
      const raw = res.data?.data;
      setPeople(Array.isArray(raw) ? raw : Array.isArray(raw?.items) ? raw.items : []);
      const meta = res.data?.meta;
      if (meta) {
        setTotalPages(meta.totalPages || 1);
        setTotalItems(meta.total);
      }
    } catch {
      setPeople([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [q, activeChip, nearby, nearbyCoords, page]);

  const requestLocationAndFilter = async () => {
    setLocatingNearby(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        const pos = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        setNearbyCoords({
          lat: Number(pos.coords.latitude.toFixed(4)),
          lng: Number(pos.coords.longitude.toFixed(4)),
        });
        setLocationPrompt(null);
        setNearby(true);
      } else if (me?.profile?.city) {
        setNearbyCoords(null);
        setLocationPrompt(null);
        setNearby(true);
      } else {
        setLocationPrompt('denied');
      }
    } catch {
      if (me?.profile?.city) {
        setNearbyCoords(null);
        setLocationPrompt(null);
        setNearby(true);
      } else {
        setLocationPrompt('denied');
      }
    } finally {
      setLocatingNearby(false);
    }
  };

  const handleToggleNearby = async () => {
    if (nearby) {
      setNearby(false);
      return;
    }
    const existing = await Location.getForegroundPermissionsAsync();
    if (existing.status === 'granted') {
      await requestLocationAndFilter();
      return;
    }
    setLocationPrompt('explain');
  };

  useEffect(() => {
    void loadPeople();
  }, [loadPeople, discoverVersion]);

  const firstName = me?.profile?.fullName?.split(' ')[0] || 'Friend';

  const toggleFollow = async (person: UserProfile) => {
    const nextState = !person.isFollowing;
    setFollowingId(person.id);
    setPeople((prev) =>
      prev.map((p) => (p.id === person.id ? { ...p, isFollowing: nextState } : p)),
    );
    try {
      if (nextState) {
        await api.post(`/follows/${person.id}`);
      } else {
        await api.delete(`/follows/${person.id}`);
      }
    } catch {
      setPeople((prev) =>
        prev.map((p) => (p.id === person.id ? { ...p, isFollowing: !nextState } : p)),
      );
    } finally {
      setFollowingId(null);
    }
  };

  const renderHeader = () => (
    <View style={styles.headerWrap}>
      {/* Editorial Intro Block */}
      <View style={styles.editorialTop}>
        <Text style={styles.kicker}>IDEAS · STARTUPS · COLLABORATION</Text>
        <Text style={styles.heroTitle}>
          Who are you sharing a cup with, {firstName}?
        </Text>
      </View>

      {/* Clean Search Bar with Nearby toggle */}
      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={18} color={COLORS.textSecondary} />
        <TextInput
          value={q}
          onChangeText={setQ}
          onSubmitEditing={() => loadPeople()}
          returnKeyType="search"
          placeholder="Search founders, skills, topics..."
          placeholderTextColor={COLORS.textSecondary}
          style={styles.searchInput}
        />
        {q.length > 0 ? (
          <TouchableOpacity onPress={() => setQ('')} hitSlop={8}>
            <Ionicons name="close-circle" size={18} color={COLORS.textSecondary} />
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          onPress={handleToggleNearby}
          disabled={locatingNearby}
          style={[styles.nearbyPill, nearby && styles.nearbyPillActive]}
        >
          {locatingNearby ? (
            <ActivityIndicator size="small" color={nearby ? COLORS.surface : COLORS.primary} />
          ) : (
            <Ionicons
              name={nearby ? 'locate' : 'locate-outline'}
              size={13}
              color={nearby ? COLORS.surface : COLORS.primary}
            />
          )}
          <Text style={[styles.nearbyText, nearby && { color: COLORS.surface }]}>
            Nearby
          </Text>
        </TouchableOpacity>
      </View>

      {/* Filter Strip */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
      >
        {QUICK_FILTERS.map((chip) => {
          const active = activeChip === chip;
          return (
            <TouchableOpacity
              key={chip}
              onPress={() => {
                setPage(1);
                setActiveChip(chip);
              }}
              activeOpacity={0.8}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && { color: COLORS.surface }]}>
                {chip}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Directory</Text>
        <Text style={styles.sectionCount}>
          {people.length} {people.length === 1 ? 'person' : 'people'}
        </Text>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <FlatList
        ref={listRef}
        data={people}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={renderHeader}
        ListFooterComponent={
          <PaginationBar
            page={page}
            totalPages={totalPages}
            totalItems={totalItems}
            loading={loading}
            onPageChange={(next) => {
              setPage(next);
              listRef.current?.scrollToOffset({ offset: 0, animated: true });
            }}
          />
        }
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadPeople(true)} />}
        ListEmptyComponent={
          loading ? (
            <CardListSkeleton count={4} />
          ) : (
            <EmptyState
              icon="people-outline"
              title="No matching members yet"
              subtitle="Ensure your backend is running or try another topic filter."
            />
          )
        }
        renderItem={({ item }) => {
          const skills = item.skills || [];
          const interests = item.interests || [];
          const fullName = item.fullName || 'Member';
          const initials = fullName
            .split(' ')
            .filter(Boolean)
            .map((p) => p[0])
            .join('')
            .slice(0, 2)
            .toUpperCase();
          const tags = [...skills.slice(0, 2), ...interests.slice(0, 2)].slice(0, 3);
          const extraCount = Math.max(0, skills.length + interests.length - tags.length);
          const avatarUri = resolveMediaUrl(item.avatarUrl);

          return (
            <TouchableOpacity
              activeOpacity={0.92}
              onPress={() => navigation.navigate('UserProfile', { userId: item.id })}
              style={[styles.rowCard, SHADOWS.sm]}
            >
              {/* Modern Profile Header */}
              <View style={styles.rowTop}>
                <View style={styles.avatarContainer}>
                  {avatarUri ? (
                    <Image
                      source={{ uri: avatarUri }}
                      style={styles.squareAvatarImg}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={styles.squareAvatar}>
                      <Text style={styles.squareAvatarText}>{initials || 'CP'}</Text>
                    </View>
                  )}
                  {item.isVerifiedProfile ? (
                    <View style={styles.verifiedBadge}>
                      <Ionicons name="checkmark" size={10} color={COLORS.surface} />
                    </View>
                  ) : null}
                </View>

                <View style={{ flex: 1, marginLeft: 13, marginRight: 10 }}>
                  <Text style={styles.name}>
                    {item.fullName}
                  </Text>
                  <Text style={styles.meta}>
                    {item.profession || 'Builder & Member'}
                  </Text>
                  <View style={[styles.locationRow, { gap: 8, flexWrap: 'wrap' }]}>
                    <PresenceBadge isOnline={item.isOnline} />
                    {item.distanceKm != null ? (
                      <View style={styles.distanceTag}>
                        <Ionicons name="navigate" size={10} color={COLORS.primary} />
                        <Text style={styles.distanceTagText}>{item.distanceKm} km away</Text>
                      </View>
                    ) : item.city ? (
                      <View style={styles.cityTag}>
                        <Ionicons name="location-outline" size={11} color={COLORS.textSecondary} />
                        <Text style={styles.cityTagText}>{item.city}</Text>
                      </View>
                    ) : null}
                  </View>
                </View>

                <View style={styles.guffBadge}>
                  <Ionicons name="cafe" size={12} color={COLORS.accent} />
                  <Text style={styles.guffCount}>{item.completedGuffsCount}</Text>
                </View>
              </View>

              {item.bio ? (
                <Text style={styles.bio}>
                  {item.bio}
                </Text>
              ) : null}

              {/* Sleek Skill & Interest Pills */}
              {tags.length > 0 ? (
                <View style={styles.tagsRow}>
                  {tags.map((tag, idx) => (
                    <View key={`${tag}-${idx}`} style={styles.tagPill}>
                      <Text style={styles.tagPillText}>{tag}</Text>
                    </View>
                  ))}
                  {extraCount > 0 ? (
                    <View style={styles.tagPillMuted}>
                      <Text style={styles.tagPillMutedText}>+{extraCount}</Text>
                    </View>
                  ) : null}
                </View>
              ) : null}

              {/* Split Action Footer */}
              <View style={styles.rowFooter}>
                <TouchableOpacity
                  onPress={() => toggleFollow(item)}
                  disabled={followingId === item.id}
                  style={[
                    styles.followBtn,
                    item.isFollowing && styles.followBtnActive,
                  ]}
                  activeOpacity={0.85}
                >
                  {followingId === item.id ? (
                    <ActivityIndicator
                      size="small"
                      color={item.isFollowing ? COLORS.primary : COLORS.dark}
                    />
                  ) : (
                    <>
                      <Ionicons
                        name={item.isFollowing ? 'checkmark' : 'person-add-outline'}
                        size={14}
                        color={item.isFollowing ? COLORS.primary : COLORS.dark}
                      />
                      <Text
                        style={[
                          styles.followBtnText,
                          item.isFollowing && styles.followBtnTextActive,
                        ]}
                      >
                        {item.isFollowing ? 'Following' : 'Follow'}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() =>
                    navigation.navigate('CreateProposal', {
                      recipientId: item.id,
                      recipientName: item.fullName,
                    })
                  }
                  style={styles.inviteBtn}
                  activeOpacity={0.88}
                >
                  <Ionicons name="cafe-outline" size={15} color={COLORS.surface} />
                  <Text style={styles.inviteBtnText}>Ask for Chiya</Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          );
        }}
      />

      <PermissionModal
        visible={locationPrompt !== null}
        icon="locate-outline"
        badgeLabel="PRIVACY FIRST"
        title={
          locationPrompt === 'denied'
            ? 'Enable Location in Settings'
            : 'Find Founders Near You'
        }
        subtitle={
          locationPrompt === 'denied'
            ? 'Location access is currently turned off. Enable it in device settings or add your city in Profile.'
            : 'Chiya Puff uses your approximate area to suggest nearby founders and builders open for a cup of chiya.'
        }
        bullets={[
          'Only approximate distance (~1.1 km) is shown—never your exact GPS pin.',
          'You can turn off Nearby discovery anytime in Profile.',
        ]}
        primaryLabel="Allow Location"
        showSettingsButton={locationPrompt === 'denied'}
        loading={locatingNearby}
        onPrimary={requestLocationAndFilter}
        onClose={() => setLocationPrompt(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  list: { paddingHorizontal: SPACING.md, paddingBottom: 110 },
  headerWrap: { paddingTop: 6, paddingBottom: 6 },
  editorialTop: {
    marginBottom: 14,
  },
  kicker: {
    fontFamily: FONTS.sansBold,
    fontSize: 11,
    letterSpacing: 1.1,
    color: COLORS.accent,
    marginBottom: 6,
  },
  nearbyPill: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primarySoft,
  },
  nearbyPillActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  nearbyText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    color: COLORS.primary,
  },
  heroTitle: {
    fontFamily: FONTS.displaySemiBold,
    fontSize: 27,
    lineHeight: 34,
    color: COLORS.dark,
    letterSpacing: -0.3,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    height: 46,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 15, color: COLORS.dark },
  chipsRow: { paddingVertical: 12, gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: { backgroundColor: COLORS.dark, borderColor: COLORS.dark },
  chipText: { fontSize: 13, fontWeight: '600', color: COLORS.dark },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    marginBottom: 4,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  sectionCount: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  rowCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    marginTop: 14,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  avatarContainer: { position: 'relative' },
  squareAvatar: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  squareAvatarImg: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: COLORS.background,
  },
  squareAvatarText: {
    fontFamily: FONTS.sansBold,
    fontSize: 16,
    color: COLORS.surface,
  },
  verifiedBadge: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.success,
    borderWidth: 2,
    borderColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { ...TYPOGRAPHY.h3, color: COLORS.dark, flexShrink: 1 },
  presenceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  presenceBadgeActive: { backgroundColor: COLORS.successSoft },
  presenceBadgeInactive: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  presenceDot: { width: 6, height: 6, borderRadius: 3 },
  presenceBadgeText: { fontFamily: FONTS.sansBold, fontSize: 10 },
  meta: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  locationRow: { flexDirection: 'row', alignItems: 'center', marginTop: 5 },
  distanceTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primarySoft,
  },
  distanceTagText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 11,
    color: COLORS.primary,
  },
  cityTag: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  cityTagText: {
    fontFamily: FONTS.sansRegular,
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  guffBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 9,
    height: 26,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.accentSoft,
    flexShrink: 0,
  },
  guffCount: {
    fontFamily: FONTS.sansBold,
    fontSize: 12,
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: COLORS.accent,
  },
  bio: {
    ...TYPOGRAPHY.body,
    color: COLORS.dark,
    marginTop: 12,
    lineHeight: 20,
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 12,
  },
  tagPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tagPillText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11.5,
    color: COLORS.dark,
  },
  tagPillMuted: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.background,
  },
  tagPillMutedText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  rowFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 10,
  },
  followBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  followBtnActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  followBtnText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: COLORS.dark,
  },
  followBtnTextActive: {
    color: COLORS.primary,
  },
  inviteBtn: {
    flex: 1.35,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    height: 40,
    borderRadius: 12,
  },
  inviteBtnText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13.5,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: COLORS.surface,
  },
});
