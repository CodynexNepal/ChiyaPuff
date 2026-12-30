import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CustomModal } from '../components/CustomModal';
import { PaginationBar } from '../components/PaginationBar';
import { CardListSkeleton } from '../components/Skeleton';
import { Avatar, Button, Card, EmptyState, Input } from '../components/UI';
import { api } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useRealtimeStore } from '../store/realtimeStore';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { ProblemItem } from '../types';

const STATUS_BADGE: Record<string, { bg: string; text: string; label: string }> = {
  OPEN: { bg: COLORS.successSoft, text: COLORS.success, label: 'OPEN' },
  IN_DISCUSSION: { bg: COLORS.accentSoft, text: COLORS.accent, label: 'IN DISCUSSION' },
  RESOLVED: { bg: COLORS.primarySoft, text: COLORS.primary, label: 'RESOLVED' },
  ARCHIVED: { bg: COLORS.background, text: COLORS.textSecondary, label: 'ARCHIVED' },
};

const FILTER_TABS: Array<{ key: 'ALL' | 'OPEN' | 'IN_DISCUSSION' | 'RESOLVED'; label: string }> = [
  { key: 'ALL', label: 'All' },
  { key: 'OPEN', label: 'Open' },
  { key: 'IN_DISCUSSION', label: 'Discussing' },
  { key: 'RESOLVED', label: 'Resolved' },
];

export function ProblemsScreen({
  navigation,
}: {
  navigation: { navigate: (s: string, p?: Record<string, unknown>) => void };
}) {
  const user = useAuthStore((s) => s.user);
  const [problems, setProblems] = useState<ProblemItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OPEN' | 'IN_DISCUSSION' | 'RESOLVED'>('ALL');
  const [search, setSearch] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState<number | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [interestModalVisible, setInterestModalVisible] = useState(false);
  const listRef = useRef<FlatList<ProblemItem>>(null);
  const problemsVersion = useRealtimeStore((s) => s.versions.problems);

  const loadProblems = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await api.get('/problems', {
        params: {
          page,
          limit: 10,
          ...(statusFilter !== 'ALL' ? { status: statusFilter } : {}),
        },
      });
      setProblems(res.data.data || []);
      const meta = res.data?.meta;
      if (meta) {
        setTotalPages(meta.totalPages || 1);
        setTotalItems(meta.total);
      }
    } catch {
      setProblems([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    void loadProblems();
  }, [loadProblems, problemsVersion]);

  const visibleProblems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return problems;
    return problems.filter((p) => {
      const skillsMatch = (p.requiredSkills || []).some((s) => s.toLowerCase().includes(q));
      return (
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        skillsMatch
      );
    });
  }, [problems, search]);

  const expressInterest = async (id: string) => {
    setBusyId(id);
    try {
      await api.post(`/problems/${id}/interest`, {});
      setInterestModalVisible(true);
      await loadProblems(true);
    } catch {
      // ignore
    } finally {
      setBusyId(null);
    }
  };

  const resolveProblem = async (id: string) => {
    setBusyId(id);
    try {
      await api.post(`/problems/${id}/resolve`, {});
      await loadProblems(true);
    } catch {
      // ignore
    } finally {
      setBusyId(null);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerBlock}>
        <View style={styles.headerTopRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.kicker}>REAL-WORLD CHALLENGES</Text>
            <Text style={styles.topTitle}>Problem of the Day</Text>
          </View>
          <TouchableOpacity
            onPress={() => navigation.navigate('CreateProblem')}
            activeOpacity={0.88}
            style={styles.publishBtn}
          >
            <Ionicons name="add" size={16} color={COLORS.surface} />
            <Text style={styles.publishText}>Publish</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={17} color={COLORS.textSecondary} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search challenges or required skills..."
            placeholderTextColor={COLORS.textSecondary}
            style={styles.searchInput}
          />
          {search ? (
            <TouchableOpacity onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={17} color={COLORS.textSecondary} />
            </TouchableOpacity>
          ) : null}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {FILTER_TABS.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                onPress={() => {
                  setPage(1);
                  setStatusFilter(tab.key);
                }}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        ref={listRef}
        data={visibleProblems}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: SPACING.md, paddingBottom: 40 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadProblems(true)} />
        }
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
        ListEmptyComponent={
          loading ? (
            <CardListSkeleton count={3} />
          ) : (
            <EmptyState
              icon="bulb-outline"
              title="No matching problems"
              subtitle="Share a real-world startup or engineering challenge to collaborate on."
            />
          )
        }
        renderItem={({ item }) => {
          const badge = STATUS_BADGE[item.status] || STATUS_BADGE.OPEN;
          const isExpanded = Boolean(expandedIds[item.id]);
          const skills = item.requiredSkills || [];
          const canExpand = item.description.length > 110 || item.description.includes('\n');

          return (
            <View style={[styles.card, SHADOWS.sm]}>
              {/* Author & Status Row */}
              <View style={styles.cardHeader}>
                <TouchableOpacity
                  style={styles.authorTap}
                  activeOpacity={0.75}
                  onPress={() => {
                    if (item.authorId === user?.id) {
                      navigation.navigate('Profile');
                    } else {
                      navigation.navigate('UserProfile', { userId: item.authorId });
                    }
                  }}
                >
                  <Avatar
                    name={item.author?.profile?.fullName}
                    uri={item.author?.profile?.avatarUrl}
                    size={36}
                  />
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={styles.authorName} numberOfLines={1}>
                      {item.author?.profile?.fullName || 'Member'}
                    </Text>
                    <Text style={styles.meta} numberOfLines={1}>
                      {item.location || item.author?.profile?.profession || 'Open challenge'}
                    </Text>
                  </View>
                </TouchableOpacity>

                <View style={[styles.statusPill, { backgroundColor: badge.bg }]}>
                  <Text style={[styles.status, { color: badge.text }]}>{badge.label}</Text>
                </View>
              </View>

              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.body} numberOfLines={isExpanded ? undefined : 3}>
                {item.description}
              </Text>
              {canExpand ? (
                <TouchableOpacity
                  onPress={() =>
                    setExpandedIds((curr) => ({ ...curr, [item.id]: !isExpanded }))
                  }
                  style={styles.readMoreBtn}
                >
                  <Text style={styles.readMoreText}>
                    {isExpanded ? 'Show less' : 'Read more'}
                  </Text>
                </TouchableOpacity>
              ) : null}

              {item.expectedOutcome ? (
                <View style={styles.outcomeBox}>
                  <Text style={styles.outcomeLabel}>EXPECTED OUTCOME</Text>
                  <Text style={styles.outcomeText}>{item.expectedOutcome}</Text>
                </View>
              ) : null}

              {skills.length > 0 ? (
                <View style={styles.skillsRow}>
                  {skills.slice(0, 4).map((skill, idx) => (
                    <View key={`${skill}-${idx}`} style={styles.skillPill}>
                      <Text style={styles.skillPillText}>{skill}</Text>
                    </View>
                  ))}
                  {skills.length > 4 ? (
                    <View style={styles.skillPillMuted}>
                      <Text style={styles.skillPillMutedText}>+{skills.length - 4}</Text>
                    </View>
                  ) : null}
                </View>
              ) : null}

              <View style={styles.statsStrip}>
                <Ionicons name="people-outline" size={14} color={COLORS.textSecondary} />
                <Text style={styles.statsText}>
                  {item._count?.interests ?? 0} interested
                </Text>
              </View>

              <View style={styles.actions}>
                {item.authorId === user?.id ? (
                  item.status !== 'RESOLVED' ? (
                    <Button
                      title="Mark Resolved"
                      variant="dark"
                      loading={busyId === item.id}
                      onPress={() => resolveProblem(item.id)}
                      style={{ flex: 1, minHeight: 42 }}
                    />
                  ) : null
                ) : (
                  <>
                    <Button
                      title="Interested"
                      variant="soft"
                      loading={busyId === item.id}
                      onPress={() => expressInterest(item.id)}
                      style={{ flex: 1, minHeight: 42 }}
                    />
                    <Button
                      title="Propose Chiya"
                      icon="cafe-outline"
                      onPress={() =>
                        navigation.navigate('CreateProposal', {
                          recipientId: item.authorId,
                          recipientName: item.author?.profile?.fullName || 'Author',
                          problemId: item.id,
                        })
                      }
                      style={{ flex: 1.35, minHeight: 42 }}
                    />
                  </>
                )}
              </View>
            </View>
          );
        }}
      />

      <CustomModal
        visible={interestModalVisible}
        title="Interest recorded"
        message="The problem author has been notified."
        icon="checkmark-circle-outline"
        confirmText="Okay"
        cancelText={null}
        onConfirm={() => setInterestModalVisible(false)}
        onClose={() => setInterestModalVisible(false)}
      />
    </View>
  );
}

export function CreateProblemScreen({ navigation }: { navigation: { goBack: () => void } }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [expectedOutcome, setExpectedOutcome] = useState('');
  const [skills, setSkills] = useState('');
  const [location, setLocation] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorModal, setErrorModal] = useState<string | null>(null);

  const handleCreate = async () => {
    if (!title.trim() || !description.trim() || !expectedOutcome.trim()) {
      setErrorModal('Please fill title, description, and expected outcome.');
      return;
    }
    setLoading(true);
    try {
      await api.post('/problems', {
        title: title.trim(),
        description: description.trim(),
        expectedOutcome: expectedOutcome.trim(),
        location: location.trim() || undefined,
        requiredSkills: skills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      navigation.goBack();
    } catch {
      setErrorModal('Could not publish problem right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ padding: SPACING.md, paddingBottom: 40 }}
      keyboardShouldPersistTaps="handled"
    >
      <Card>
        <Text style={styles.formSection}>1. THE CHALLENGE</Text>
        <Input
          label="Problem Title *"
          value={title}
          onChangeText={setTitle}
          placeholder="e.g. Last-mile cold chain logistics in Kathmandu"
        />
        <Input
          label="Description *"
          value={description}
          onChangeText={setDescription}
          multiline
          placeholder="Explain the problem, context, and who it affects..."
        />
      </Card>

      <Card>
        <Text style={styles.formSection}>2. OUTCOME &amp; SKILLS</Text>
        <Input
          label="Expected Outcome *"
          value={expectedOutcome}
          onChangeText={setExpectedOutcome}
          multiline
          placeholder="e.g. Co-design a pilot route planner or MVP prototype"
        />
        <Input
          label="Required Skills (comma separated)"
          value={skills}
          onChangeText={setSkills}
          placeholder="Logistics, React Native, Supply Chain"
        />
        <Input
          label="Location (optional)"
          value={location}
          onChangeText={setLocation}
          placeholder="Kathmandu / Remote"
        />
      </Card>

      <Button title="Publish Problem" onPress={handleCreate} loading={loading} />

      <CustomModal
        visible={errorModal !== null}
        title="Missing fields"
        message={errorModal || ''}
        icon="alert-circle-outline"
        confirmText="Okay"
        cancelText={null}
        onConfirm={() => setErrorModal(null)}
        onClose={() => setErrorModal(null)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  headerBlock: {
    paddingHorizontal: SPACING.md,
    paddingTop: 12,
    paddingBottom: 10,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  kicker: { fontFamily: FONTS.sansBold, fontSize: 10.5, letterSpacing: 1, color: COLORS.accent },
  topTitle: { ...TYPOGRAPHY.h1, color: COLORS.dark, marginTop: 2 },
  publishBtn: {
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    borderRadius: RADIUS.pill,
  },
  publishText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    color: COLORS.surface,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    height: 42,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontFamily: FONTS.sansRegular,
    fontSize: 14,
    color: COLORS.dark,
  },
  filterRow: {
    paddingTop: 10,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  filterChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  filterText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12.5,
    color: COLORS.dark,
  },
  filterTextActive: {
    color: COLORS.surface,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    marginBottom: 14,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 8,
  },
  authorTap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  authorName: {
    fontFamily: FONTS.sansBold,
    fontSize: 14,
    color: COLORS.dark,
  },
  statusPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  status: { fontFamily: FONTS.sansBold, fontSize: 10, letterSpacing: 0.4 },
  title: {
    fontFamily: FONTS.displaySemiBold,
    fontSize: 18.5,
    lineHeight: 24,
    color: COLORS.dark,
  },
  meta: { ...TYPOGRAPHY.caption, color: COLORS.textSecondary, marginTop: 1 },
  body: {
    ...TYPOGRAPHY.body,
    fontSize: 14.5,
    lineHeight: 21,
    color: COLORS.textSecondary,
    marginTop: 8,
  },
  readMoreBtn: {
    marginTop: 6,
    alignSelf: 'flex-start',
    paddingVertical: 3,
    paddingHorizontal: 10,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primarySoft,
  },
  readMoreText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    color: COLORS.primary,
  },
  outcomeBox: {
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.accent,
    backgroundColor: COLORS.background,
  },
  outcomeLabel: {
    fontFamily: FONTS.sansBold,
    fontSize: 10,
    letterSpacing: 0.8,
    color: COLORS.accent,
    marginBottom: 2,
  },
  outcomeText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.dark,
  },
  skillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 12,
  },
  skillPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  skillPillText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11.5,
    color: COLORS.dark,
  },
  skillPillMuted: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.background,
  },
  skillPillMutedText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
  },
  statsText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  formSection: {
    fontFamily: FONTS.sansBold,
    fontSize: 11,
    letterSpacing: 1,
    color: COLORS.accent,
    marginBottom: 12,
  },
});
