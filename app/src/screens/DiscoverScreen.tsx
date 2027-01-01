import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Keyboard,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Location from 'expo-location';
import { Feather, Ionicons } from '@expo/vector-icons';
import { PermissionModal } from '../components/PermissionModal';
import { InfiniteScrollFooter } from '../components/PaginationBar';
import { EmptyState } from '../components/UI';
import { CardListSkeleton, SkeletonBox } from '../components/Skeleton';
import { api, resolveMediaUrl } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useRealtimeStore } from '../store/realtimeStore';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { SynergyMatch, UserProfile } from '../types';

const QUICK_FILTERS = ['All', 'Kathmandu', 'Startups', 'FinTech', 'SaaS', 'Design'];

export function DiscoverScreen({
  navigation,
}: {
  navigation: { navigate: (screen: string, params?: Record<string, unknown>) => void };
}) {
  const me = useAuthStore((s) => s.user);
  const [people, setPeople] = useState<UserProfile[]>([]);
  const [synergyMatches, setSynergyMatches] = useState<SynergyMatch[]>([]);
  const [synergyLoading, setSynergyLoading] = useState(true);
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [activeChip, setActiveChip] = useState('All');
  const [nearby, setNearby] = useState(false);
  const [nearbyCoords, setNearbyCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locatingNearby, setLocatingNearby] = useState(false);
  const [locationPrompt, setLocationPrompt] = useState<'explain' | 'denied' | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState<number | undefined>(undefined);
  const [followingId, setFollowingId] = useState<string | null>(null);
  const listRef = useRef<FlatList<UserProfile>>(null);
  const discoverVersion = useRealtimeStore((s) => s.versions.discover);

  const loadSynergy = useCallback(async () => {
    setSynergyLoading(true);
    try {
      const res = await api.get('/discover/synergy', {
        params: {
          limit: 6,
          ...(nearbyCoords ? { lat: nearbyCoords.lat, lng: nearbyCoords.lng } : {}),
        },
      });
      const raw = res.data?.data;
      setSynergyMatches(Array.isArray(raw) ? raw : []);
    } catch {
      setSynergyMatches([]);
    } finally {
      setSynergyLoading(false);
    }
  }, [nearbyCoords]);

  const dismissMatch = async (targetId: string) => {
    setSynergyMatches((prev) => prev.filter((m) => m.id !== targetId));
    try {
      await api.post(`/discover/dismiss/${targetId}`);
    } catch {
      // keep optimistic dismiss
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQ(q);
    }, 300);
    return () => clearTimeout(timer);
  }, [q]);

  const loadPeople = useCallback(async (isRefresh = false, nextPage?: number) => {
    const isLoadMore = Boolean(nextPage && nextPage > 1);
    const targetPage = isLoadMore ? nextPage! : 1;
    if (isLoadMore) setLoadingMore(true);
    else if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const chipQuery = activeChip !== 'All' ? activeChip : undefined;
      const res = await api.get('/discover', {
        params: {
          ...(debouncedQ.trim() ? { q: debouncedQ.trim() } : chipQuery ? { q: chipQuery } : {}),
          ...(nearby ? { nearby: 'true' } : {}),
          ...(nearby && nearbyCoords ? { lat: nearbyCoords.lat, lng: nearbyCoords.lng } : {}),
          page: targetPage,
          limit: 10,
        },
      });
      const raw = res.data?.data;
      const nextList: UserProfile[] = Array.isArray(raw)
        ? raw
        : Array.isArray(raw?.items)
          ? raw.items
          : [];
      if (isLoadMore) {
        setPeople((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...nextList.filter((p) => !seen.has(p.id))];
        });
      } else {
        setPeople(nextList);
      }
      setPage(targetPage);
      const meta = res.data?.meta;
      if (meta) {
        setTotalPages(meta.totalPages || 1);
      }
    } catch {
      if (!isLoadMore && !isRefresh) setPeople([]);
    } finally {
      setLoading(false);
      setLoadingMore(false);
      setRefreshing(false);
    }
  }, [debouncedQ, activeChip, nearby, nearbyCoords]);

  const handleLoadMore = useCallback(() => {
    if (loading || refreshing || loadingMore || page >= totalPages) return;
    void loadPeople(false, page + 1);
  }, [loading, refreshing, loadingMore, page, totalPages, loadPeople]);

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

  useEffect(() => {
    void loadSynergy();
  }, [loadSynergy, discoverVersion]);

  const firstName = me?.profile?.fullName?.split(' ')[0] || 'Friend';

  const searchSuggestions = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) {
      return { topics: [] as string[], people: [] as UserProfile[] };
    }
    const topicSet = new Set<string>();
    for (const chip of QUICK_FILTERS) {
      if (chip !== 'All' && chip.toLowerCase().includes(term)) {
        topicSet.add(chip);
      }
    }
    for (const person of people) {
      for (const s of person.skills || []) {
        if (s.toLowerCase().includes(term)) topicSet.add(s);
      }
      for (const i of person.interests || []) {
        if (i.toLowerCase().includes(term)) topicSet.add(i);
      }
      if (person.profession && person.profession.toLowerCase().includes(term)) {
        topicSet.add(person.profession);
      }
    }
    return {
      topics: Array.from(topicSet).slice(0, 6),
      people: people.slice(0, 4),
    };
  }, [q, people]);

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

  const headerElement = (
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
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
          onChangeText={(text) => {
            setPage(1);
            setQ(text);
          }}
          onSubmitEditing={() => {
            setPage(1);
            setDebouncedQ(q);
            setSearchFocused(false);
          }}
          returnKeyType="search"
          placeholder="Search founders, skills, topics"
          placeholderTextColor={COLORS.textSecondary}
          style={styles.searchInput}
        />
        {q.length > 0 ? (
          <TouchableOpacity
            onPress={() => {
              setPage(1);
              setQ('');
              setDebouncedQ('');
            }}
            hitSlop={8}
          >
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

      {/* Live Search Options Dropdown */}
      {searchFocused && q.trim().length > 0 ? (
        <View style={[styles.searchDropdown, SHADOWS.md]}>
          {loading && searchSuggestions.people.length === 0 ? (
            <View style={styles.searchDropdownLoading}>
              <ActivityIndicator size="small" color={COLORS.primary} />
              <Text style={styles.searchDropdownHint}>Searching members &amp; topics...</Text>
            </View>
          ) : null}

          {searchSuggestions.topics.length > 0 ? (
            <View style={styles.searchDropdownSection}>
              <Text style={styles.searchDropdownLabel}>Skills &amp; Topics</Text>
              <View style={styles.searchDropdownPills}>
                {searchSuggestions.topics.map((topic) => (
                  <TouchableOpacity
                    key={topic}
                    onPress={() => {
                      setPage(1);
                      setQ(topic);
                      setDebouncedQ(topic);
                      setSearchFocused(false);
                      Keyboard.dismiss();
                    }}
                    style={styles.searchTopicPill}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="search-outline" size={12} color={COLORS.primary} />
                    <Text style={styles.searchTopicPillText}>{topic}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ) : null}

          {searchSuggestions.people.length > 0 ? (
            <View style={styles.searchDropdownSection}>
              <Text style={styles.searchDropdownLabel}>People</Text>
              {searchSuggestions.people.map((person) => {
                const avatarUri = resolveMediaUrl(person.avatarUrl);
                const initials = (person.fullName || 'M')
                  .split(' ')
                  .filter(Boolean)
                  .map((p) => p[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase();
                return (
                  <TouchableOpacity
                    key={person.id}
                    onPress={() => {
                      setSearchFocused(false);
                      Keyboard.dismiss();
                      navigation.navigate('UserProfile', { userId: person.id });
                    }}
                    style={styles.searchPersonRow}
                    activeOpacity={0.8}
                  >
                    {avatarUri ? (
                      <Image source={{ uri: avatarUri }} style={styles.searchPersonAvatar} />
                    ) : (
                      <View style={styles.searchPersonFallback}>
                        <Text style={styles.searchPersonFallbackText}>{initials}</Text>
                      </View>
                    )}
                    <View style={styles.searchPersonMeta}>
                      <Text style={styles.searchPersonName} numberOfLines={1}>
                        {person.fullName}
                      </Text>
                      <Text style={styles.searchPersonSub} numberOfLines={1}>
                        {[person.profession || 'Builder', person.city].filter(Boolean).join(' · ')}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={15} color={COLORS.textSecondary} />
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : !loading && searchSuggestions.topics.length === 0 ? (
            <Text style={styles.searchDropdownHint}>
              No matching people or topics for &ldquo;{q.trim()}&rdquo;
            </Text>
          ) : null}
        </View>
      ) : null}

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

      {/* Recommended for Tea */}
      {!q.trim() && (synergyLoading || synergyMatches.length > 0) ? (
        <View style={styles.synergySection}>
          <View style={styles.synergyHeaderRow}>
            <Text style={styles.synergyTitle}>Recommended</Text>
          </View>

          {synergyLoading ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.synergyRow}
            >
              {[0, 1].map((idx) => (
                <View key={idx} style={[styles.synergyCard, SHADOWS.sm]}>
                  <View style={styles.synergyContentTop}>
                    <View style={styles.synergyTop}>
                      <SkeletonBox width={42} height={42} borderRadius={21} />
                      <View style={{ flex: 1, gap: 6 }}>
                        <SkeletonBox width="64%" height={14} />
                        <SkeletonBox width="48%" height={11} />
                      </View>
                    </View>
                    <View style={{ marginTop: 12 }}>
                      <SkeletonBox width={86} height={22} borderRadius={8} />
                    </View>
                    <SkeletonBox width="100%" height={12} style={{ marginTop: 10 }} />
                    <SkeletonBox width="74%" height={12} style={{ marginTop: 6 }} />
                  </View>
                  <SkeletonBox
                    width="100%"
                    height={40}
                    borderRadius={10}
                    style={{ marginTop: 16 }}
                  />
                </View>
              ))}
            </ScrollView>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.synergyRow}
            >
              {synergyMatches.map((match) => (
                <TouchableOpacity
                  key={match.id}
                  activeOpacity={0.9}
                  onPress={() => navigation.navigate('UserProfile', { userId: match.id })}
                  style={[styles.synergyCard, SHADOWS.sm]}
                >
                  <View style={styles.synergyContentTop}>
                    <View style={styles.synergyTop}>
                      <View style={styles.synergyAvatarWrap}>
                        {match.avatarUrl ? (
                          <Image
                            source={{ uri: resolveMediaUrl(match.avatarUrl) }}
                            style={styles.synergyAvatar}
                          />
                        ) : (
                          <View style={styles.synergyAvatarFallback}>
                            <Text style={styles.synergyAvatarText}>
                              {match.fullName
                                .split(' ')
                                .filter(Boolean)
                                .map((p) => p[0])
                                .join('')
                                .slice(0, 2)
                                .toUpperCase()}
                            </Text>
                          </View>
                        )}
                        {match.isOnline ? <View style={styles.synergyOnlineDot} /> : null}
                      </View>
                      <View style={styles.synergyMeta}>
                        <Text style={styles.synergyName}>
                          {match.fullName}
                        </Text>
                        <Text style={styles.synergyRole}>
                          {match.profession || 'Builder'}
                          {match.city ? ` · ${match.city}` : ''}
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => void dismissMatch(match.id)}
                        hitSlop={8}
                        style={styles.synergyDismissBtn}
                        accessibilityLabel="Dismiss suggestion"
                      >
                        <Ionicons name="close" size={16} color={COLORS.textSecondary} />
                      </TouchableOpacity>
                    </View>

                    <View style={styles.synergyMatchRow}>
                      <View style={styles.synergyBadge}>
                        <Text style={styles.synergyBadgeText}>{match.synergyScore}% match</Text>
                      </View>
                      {match.isOnline ? (
                        <View style={styles.synergyActivePill}>
                          <View style={styles.synergyActiveDot} />
                          <Text style={styles.synergyActiveText}>Active now</Text>
                        </View>
                      ) : null}
                    </View>

                    <Text style={styles.synergyReasonSingle}>
                      {match.matchReasons.find((r) => !r.toLowerCase().includes('active now')) ||
                        'Complementary skills & shared interests'}
                    </Text>
                  </View>

                  <TouchableOpacity
                    style={styles.synergyInviteBtn}
                    activeOpacity={0.85}
                    onPress={() =>
                      navigation.navigate('CreateProposal', {
                        recipientId: match.id,
                        recipientName: match.fullName,
                        problemId: match.matchedProblemId ?? undefined,
                        prefillTitle: match.matchedProblemTitle
                          ? `Tea on: ${match.matchedProblemTitle.slice(0, 42)}`
                          : `Tea with ${match.fullName.split(' ')[0]}`,
                        prefillTopic: match.interests[0] || 'Startups & Entrepreneurship',
                        prefillMessage: match.suggestedIcebreaker,
                      })
                    }
                  >
                    <Text style={styles.synergyInviteText}>Ask for Tea</Text>
                  </TouchableOpacity>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}
        </View>
      ) : null}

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
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={headerElement}
        onEndReached={handleLoadMore}
        onEndReachedThreshold={0.4}
        ListFooterComponent={
          <InfiniteScrollFooter
            loadingMore={loadingMore}
            hasMore={page < totalPages}
            itemCount={people.length}
          />
        }
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              void loadPeople(true);
              void loadSynergy();
            }}
          />
        }
        ListEmptyComponent={
          loading ? (
            <CardListSkeleton count={4} />
          ) : (
            <EmptyState
              icon="people-outline"
              title="No matching members yet"
              subtitle="Try another topic filter or check your internet connection."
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
          const tags = [...skills.slice(0, 2), ...interests.filter((i) => !skills.slice(0, 2).includes(i)).slice(0, 1)].slice(0, 3);
          const extraCount = Math.max(0, skills.length + interests.length - tags.length);
          const avatarUri = resolveMediaUrl(item.avatarUrl);
          const subtitleParts = [
            item.profession || 'Builder',
            item.distanceKm != null ? `${item.distanceKm} km away` : item.city,
          ].filter(Boolean);

          return (
            <TouchableOpacity
              activeOpacity={0.9}
              onPress={() => navigation.navigate('UserProfile', { userId: item.id })}
              style={[styles.rowCard, SHADOWS.sm]}
            >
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
                  {item.isOnline ? <View style={styles.onlineDot} /> : null}
                </View>

                <View style={styles.headerTextCol}>
                  <View style={styles.nameRow}>
                    <Text style={styles.name}>
                      {item.fullName}
                    </Text>
                    {item.isVerifiedProfile ? (
                      <Ionicons
                        name="checkmark-circle"
                        size={15}
                        color={COLORS.success}
                      />
                    ) : null}
                  </View>
                  <Text style={styles.meta}>
                    {subtitleParts.join(' · ')}
                  </Text>
                </View>

                <View style={styles.guffBadge}>
                  <View style={styles.guffIconBox}>
                    <Feather name="coffee" size={14} color={COLORS.primary} />
                  </View>
                  <Text style={styles.guffCount}>{item.completedGuffsCount}</Text>
                </View>
              </View>

              {item.bio ? (
                <Text style={styles.bio}>
                  {item.bio}
                </Text>
              ) : null}

              {tags.length > 0 ? (
                <View style={styles.tagsRow}>
                  {tags.map((tag, idx) => (
                    <View key={`${tag}-${idx}`} style={styles.tagPill}>
                      <Text style={styles.tagPillText}>{tag}</Text>
                    </View>
                  ))}
                  {extraCount > 0 ? (
                    <Text style={styles.extraTagsText}>+{extraCount}</Text>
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
                  <Text style={styles.inviteBtnText}>Ask for Tea</Text>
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
            : 'Cup of Tea uses your approximate area to suggest nearby founders and builders open for a cup of tea.'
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
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 20,
    marginTop: 12,
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerTextCol: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  avatarContainer: { position: 'relative' },
  squareAvatar: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  squareAvatarImg: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: COLORS.surfaceMuted,
  },
  squareAvatarText: {
    fontFamily: FONTS.sansBold,
    fontSize: 16,
    color: COLORS.surface,
  },
  onlineDot: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: COLORS.online,
    borderWidth: 2,
    borderColor: COLORS.surface,
  },
  name: { ...TYPOGRAPHY.h3, color: COLORS.dark, flexShrink: 1 },
  meta: {
    fontFamily: FONTS.sansRegular,
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  guffBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignSelf: 'center',
  },
  guffIconBox: {
    height: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  guffCount: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 14,
    lineHeight: 16,
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
    color: COLORS.primary,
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
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  tagPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: COLORS.surfaceMuted,
  },
  tagPillText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    color: COLORS.dark,
  },
  extraTagsText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  rowFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 16,
    gap: 10,
  },
  followBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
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
    flex: 1.4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    height: 42,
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
  synergySection: {
    marginTop: 8,
    marginBottom: 16,
  },
  synergyHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  synergyTitle: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 14,
    color: COLORS.dark,
  },
  synergySubtitle: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  synergyRow: {
    gap: 12,
    paddingRight: 4,
    alignItems: 'stretch',
  },
  synergyCard: {
    width: 276,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    justifyContent: 'space-between',
  },
  synergyContentTop: {
    flexShrink: 1,
  },
  synergyTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  synergyAvatarWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    position: 'relative',
  },
  synergyOnlineDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: COLORS.online,
    borderWidth: 2,
    borderColor: COLORS.surface,
  },
  synergyAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
  },
  synergyAvatarFallback: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  synergyAvatarText: {
    fontFamily: FONTS.sansBold,
    fontSize: 13,
    color: COLORS.primary,
  },
  synergyMeta: {
    flex: 1,
  },
  synergyName: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 14.5,
    color: COLORS.dark,
  },
  synergyRole: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  synergyDismissBtn: {
    alignSelf: 'flex-start',
    padding: 2,
  },
  synergyMatchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  synergyBadge: {
    backgroundColor: COLORS.accentSoft,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  synergyBadgeText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 11.5,
    color: COLORS.accent,
  },
  synergyActivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.onlineSoft,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  synergyActiveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.online,
  },
  synergyActiveText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 11.5,
    color: COLORS.online,
  },
  synergyReasonSingle: {
    marginTop: 8,
    fontFamily: FONTS.sansRegular,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textSecondary,
  },
  synergyInviteBtn: {
    marginTop: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    height: 40,
    borderRadius: 10,
  },
  synergyInviteText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    color: COLORS.surface,
  },
  searchDropdown: {
    marginTop: 8,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
    gap: 10,
  },
  searchDropdownLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  searchDropdownHint: {
    fontFamily: FONTS.sansRegular,
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  searchDropdownSection: {
    gap: 6,
  },
  searchDropdownLabel: {
    fontFamily: FONTS.sansBold,
    fontSize: 11,
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    color: COLORS.textSecondary,
  },
  searchDropdownPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  searchTopicPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primarySoft,
  },
  searchTopicPillText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12.5,
    color: COLORS.primary,
  },
  searchPersonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
  },
  searchPersonAvatar: {
    width: 32,
    height: 32,
    borderRadius: 10,
  },
  searchPersonFallback: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchPersonFallbackText: {
    fontFamily: FONTS.sansBold,
    fontSize: 12,
    color: COLORS.primary,
  },
  searchPersonMeta: {
    flex: 1,
    minWidth: 0,
  },
  searchPersonName: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 14,
    color: COLORS.dark,
  },
  searchPersonSub: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
});
