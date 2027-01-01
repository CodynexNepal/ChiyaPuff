import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  FlatList,
  KeyboardAvoidingView,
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
import { FeedCommentsModal } from '../components/FeedCommentsModal';
import { InfiniteScrollFooter } from '../components/PaginationBar';
import { CardListSkeleton } from '../components/Skeleton';
import { Avatar, Button, Card, EmptyState, Input } from '../components/UI';
import { api } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useRealtimeStore } from '../store/realtimeStore';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { ProblemItem } from '../types';

const STATUS_BADGE: Record<string, { bg: string; text: string; label: string }> = {
  OPEN: { bg: COLORS.successSoft, text: COLORS.success, label: 'OPEN' },
  IN_DISCUSSION: { bg: COLORS.accentSoft, text: COLORS.accent, label: 'EXPLORING' },
  EXPLORING: { bg: COLORS.accentSoft, text: COLORS.accent, label: 'EXPLORING' },
  TEAM_FORMED: { bg: COLORS.primarySoft, text: COLORS.primary, label: 'TEAM FORMED' },
  RESOLVED: { bg: COLORS.primarySoft, text: COLORS.primary, label: 'SOLVED' },
  SOLVED: { bg: COLORS.primarySoft, text: COLORS.primary, label: 'SOLVED' },
  CLOSED: { bg: COLORS.surfaceMuted, text: COLORS.textSecondary, label: 'CLOSED' },
  ARCHIVED: { bg: COLORS.surfaceMuted, text: COLORS.textSecondary, label: 'ARCHIVED' },
};

const CATEGORY_OPTIONS: Array<{
  key: 'PROBLEM' | 'BUILDING_NOW' | 'COLLABORATION' | 'DISCUSSION';
  label: string;
}> = [
  { key: 'PROBLEM', label: 'Problem' },
  { key: 'BUILDING_NOW', label: 'Building Now' },
  { key: 'COLLABORATION', label: 'Collaboration' },
  { key: 'DISCUSSION', label: 'Discussion' },
];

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
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [commentsTarget, setCommentsTarget] = useState<ProblemItem | null>(null);
  const [feedbackModal, setFeedbackModal] = useState<{
    title: string;
    message: string;
    icon: keyof typeof Ionicons.glyphMap;
    destructive?: boolean;
  } | null>(null);

  const listRef = useRef<FlatList<ProblemItem>>(null);
  const problemsVersion = useRealtimeStore((s) => s.versions.problems);

  const loadProblems = useCallback(
    async (isRefresh = false, nextPage?: number) => {
      const isLoadMore = Boolean(nextPage && nextPage > 1);
      const targetPage = isLoadMore ? nextPage! : 1;
      if (isLoadMore) setLoadingMore(true);
      else if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setLoadError(false);
      try {
        const res = await api.get('/problems', {
          params: {
            page: targetPage,
            limit: 10,
            ...(statusFilter !== 'ALL' ? { status: statusFilter } : {}),
          },
        });
        const nextList: ProblemItem[] = res.data.data || [];
        if (isLoadMore) {
          setProblems((prev) => {
            const seen = new Set(prev.map((p) => p.id));
            return [...prev, ...nextList.filter((p) => !seen.has(p.id))];
          });
        } else {
          setProblems(nextList);
        }
        setPage(targetPage);
        const meta = res.data?.meta;
        if (meta) {
          setTotalPages(meta.totalPages || 1);
        }
      } catch {
        setLoadError(true);
        if (!isRefresh && !isLoadMore) setProblems([]);
      } finally {
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    },
    [statusFilter],
  );

  const handleLoadMore = useCallback(() => {
    if (loading || refreshing || loadingMore || page >= totalPages) return;
    void loadProblems(false, page + 1);
  }, [loading, refreshing, loadingMore, page, totalPages, loadProblems]);

  useEffect(() => {
    void loadProblems();
  }, [loadProblems, problemsVersion]);

  useFocusEffect(
    useCallback(() => {
      void loadProblems(true);
    }, [loadProblems]),
  );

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
      setFeedbackModal({
        title: 'Interest recorded',
        message: 'The problem author has been notified.',
        icon: 'checkmark-circle-outline',
      });
      await loadProblems(true);
    } catch (err: unknown) {
      const apiMsg = (err as { response?: { data?: { error?: { message?: string } } } })
        ?.response?.data?.error?.message;
      setFeedbackModal({
        title: 'Could not record interest',
        message: apiMsg || 'Please check your connection and try again.',
        icon: 'alert-circle-outline',
        destructive: true,
      });
    } finally {
      setBusyId(null);
    }
  };

  const resolveProblem = async (id: string) => {
    setBusyId(id);
    try {
      await api.post(`/problems/${id}/resolve`, {});
      setFeedbackModal({
        title: 'Marked as resolved',
        message: 'This challenge is now marked as resolved.',
        icon: 'checkmark-circle-outline',
      });
      await loadProblems(true);
    } catch (err: unknown) {
      const apiMsg = (err as { response?: { data?: { error?: { message?: string } } } })
        ?.response?.data?.error?.message;
      setFeedbackModal({
        title: 'Action failed',
        message: apiMsg || 'Could not update problem status right now.',
        icon: 'alert-circle-outline',
        destructive: true,
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerBlock}>
        <View style={styles.headerInner}>
          <View style={styles.headerTopRow}>
            <View style={{ flex: 1, minWidth: 0 }}>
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
            <Ionicons name="search-outline" size={16} color={COLORS.textSecondary} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search challenges or required skills"
              placeholderTextColor={COLORS.textSecondary}
              style={styles.searchInput}
              returnKeyType="search"
            />
            {search ? (
              <TouchableOpacity onPress={() => setSearch('')} hitSlop={8}>
                <Ionicons name="close-circle" size={16} color={COLORS.textSecondary} />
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
      </View>

      <FlatList
        ref={listRef}
        data={visibleProblems}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        onEndReached={handleLoadMore}
        onEndReachedThreshold={0.4}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadProblems(true)} />
        }
        ListFooterComponent={
          <View style={styles.centeredWrap}>
            <InfiniteScrollFooter
              loadingMore={loadingMore}
              hasMore={page < totalPages}
              itemCount={visibleProblems.length}
            />
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <View style={styles.centeredWrap}>
              <CardListSkeleton count={3} />
            </View>
          ) : loadError ? (
            <View style={[styles.centeredWrap, styles.errorWrap]}>
              <EmptyState
                icon="cloud-offline-outline"
                title="Could not load challenges"
                subtitle="Check your internet connection and try again."
              />
              <Button
                title="Retry"
                onPress={() => void loadProblems()}
                style={styles.retryBtn}
              />
            </View>
          ) : (
            <View style={styles.centeredWrap}>
              <EmptyState
                icon="bulb-outline"
                title="No matching problems"
                subtitle="Share a real-world startup or engineering challenge to collaborate on."
              />
            </View>
          )
        }
        renderItem={({ item }) => {
          const badge = STATUS_BADGE[item.status] || STATUS_BADGE.OPEN;
          const isExpanded = Boolean(expandedIds[item.id]);
          const skills = item.requiredSkills || [];
          const isLongDesc = item.description.length > 260;
          const visibleDesc =
            isLongDesc && !isExpanded
              ? `${item.description.slice(0, 260).trimEnd()} `
              : item.description;
          const commentsCount = item._count?.comments ?? 0;

          return (
            <View style={[styles.card, SHADOWS.sm]}>
              {/* Author & Status Row */}
              <View style={styles.cardHeader}>
                <TouchableOpacity
                  style={styles.authorTap}
                  activeOpacity={0.75}
                  onPress={() => {
                    if (item.authorId === user?.id) {
                      navigation.navigate('Main', { screen: 'Profile' });
                    } else {
                      navigation.navigate('UserProfile', { userId: item.authorId });
                    }
                  }}
                >
                  <Avatar
                    name={item.author?.profile?.fullName}
                    uri={item.author?.profile?.avatarUrl}
                    size={40}
                  />
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={styles.authorName}>
                      {item.author?.profile?.fullName || 'Member'}
                    </Text>
                    <Text style={styles.meta}>
                      {item.location || item.author?.profile?.profession || 'Open challenge'}
                    </Text>
                  </View>
                </TouchableOpacity>

                <View style={[styles.statusPill, { backgroundColor: badge.bg }]}>
                  <Text style={[styles.status, { color: badge.text }]}>{badge.label}</Text>
                </View>
              </View>

              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.body}>{visibleDesc}</Text>
              {isLongDesc ? (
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
                    <Text style={styles.moreSkillsText}>+{skills.length - 4}</Text>
                  ) : null}
                </View>
              ) : null}

              <View style={styles.statsStrip}>
                <View style={styles.statItem}>
                  <Ionicons name="people-outline" size={14} color={COLORS.textSecondary} />
                  <Text style={styles.statsText}>
                    {item._count?.interests ?? 0} interested
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setCommentsTarget(item)}
                  style={styles.commentTriggerPill}
                  hitSlop={6}
                  activeOpacity={0.75}
                >
                  <Ionicons name="chatbubble-outline" size={14} color={COLORS.primary} />
                  <Text style={styles.commentTriggerText}>
                    {commentsCount > 0
                      ? `${commentsCount} ${commentsCount === 1 ? 'Comment' : 'Comments'}`
                      : 'Add comment'}
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.actions}>
                {item.authorId === user?.id ? (
                  item.status !== 'RESOLVED' ? (
                    <Button
                      title="Mark Resolved"
                      variant="dark"
                      loading={busyId === item.id}
                      onPress={() => resolveProblem(item.id)}
                      style={{ flex: 1, minHeight: 44, borderRadius: 12 }}
                    />
                  ) : null
                ) : (
                  <>
                    <Button
                      title="Interested"
                      variant="soft"
                      loading={busyId === item.id}
                      onPress={() => expressInterest(item.id)}
                      style={{ flex: 1, minHeight: 44, borderRadius: 12 }}
                    />
                    <Button
                      title="Propose Tea"
                      icon="cafe-outline"
                      onPress={() =>
                        navigation.navigate('CreateProposal', {
                          recipientId: item.authorId,
                          recipientName: item.author?.profile?.fullName || 'Author',
                          problemId: item.id,
                          prefillTitle: `Tea on: ${item.title.slice(0, 40)}`,
                        })
                      }
                      style={{ flex: 1.35, minHeight: 44, borderRadius: 12 }}
                    />
                  </>
                )}
              </View>
            </View>
          );
        }}
      />

      <FeedCommentsModal
        visible={commentsTarget !== null}
        targetType="PROBLEM"
        targetId={commentsTarget?.id ?? null}
        title={commentsTarget?.title || ''}
        onClose={() => setCommentsTarget(null)}
        onPressAuthor={(authorId) => {
          if (authorId === user?.id) {
            navigation.navigate('Main', { screen: 'Profile' });
          } else {
            navigation.navigate('UserProfile', { userId: authorId });
          }
        }}
        onCommentAdded={(targetId) => {
          setProblems((curr) =>
            curr.map((p) =>
              p.id === targetId
                ? {
                    ...p,
                    _count: {
                      interests: p._count?.interests ?? 0,
                      comments: (p._count?.comments ?? 0) + 1,
                    },
                  }
                : p,
            ),
          );
        }}
        onCommentDeleted={(targetId, removedCount) => {
          setProblems((curr) =>
            curr.map((p) =>
              p.id === targetId
                ? {
                    ...p,
                    _count: {
                      interests: p._count?.interests ?? 0,
                      comments: Math.max(0, (p._count?.comments ?? 0) - removedCount),
                    },
                  }
                : p,
            ),
          );
        }}
      />

      <CustomModal
        visible={feedbackModal !== null}
        title={feedbackModal?.title || ''}
        message={feedbackModal?.message || ''}
        icon={feedbackModal?.icon}
        destructive={feedbackModal?.destructive}
        confirmText="Okay"
        cancelText={null}
        onConfirm={() => setFeedbackModal(null)}
        onClose={() => setFeedbackModal(null)}
      />
    </View>
  );
}

export function CreateProblemScreen({ navigation }: { navigation: { goBack: () => void } }) {
  const [opportunityCategory, setOpportunityCategory] = useState<
    'PROBLEM' | 'BUILDING_NOW' | 'COLLABORATION' | 'DISCUSSION'
  >('PROBLEM');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [expectedOutcome, setExpectedOutcome] = useState('');
  const [skills, setSkills] = useState('');
  const [location, setLocation] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorModal, setErrorModal] = useState<{ title: string; message: string } | null>(null);

  const handleCreate = async () => {
    if (!title.trim() || !description.trim() || !expectedOutcome.trim()) {
      setErrorModal({
        title: 'Missing fields',
        message: 'Please fill title, description, and expected outcome.',
      });
      return;
    }
    setLoading(true);
    try {
      await api.post('/problems', {
        title: title.trim(),
        description: description.trim(),
        expectedOutcome: expectedOutcome.trim(),
        opportunityCategory,
        location: location.trim() || undefined,
        requiredSkills: skills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      navigation.goBack();
    } catch (err: unknown) {
      const apiMsg = (err as { response?: { data?: { error?: { message?: string } } } })
        ?.response?.data?.error?.message;
      setErrorModal({
        title: 'Publish failed',
        message: apiMsg || 'Could not publish problem right now. Please try again.',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior="padding">
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.formScroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.centeredWrap}>
          <Card style={styles.formCard}>
            <Text style={styles.formSection}>1. CATEGORY &amp; CHALLENGE</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, marginBottom: 14 }}
            >
              {CATEGORY_OPTIONS.map((opt) => {
                const active = opportunityCategory === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    onPress={() => setOpportunityCategory(opt.key)}
                    style={[styles.filterChip, active && styles.filterChipActive]}
                  >
                    <Text style={[styles.filterText, active && styles.filterTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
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
              placeholder="Explain the problem, context, and who it affects"
            />
          </Card>

          <Card style={styles.formCard}>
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
        </View>
      </ScrollView>

      <CustomModal
        visible={errorModal !== null}
        title={errorModal?.title || ''}
        message={errorModal?.message || ''}
        icon="alert-circle-outline"
        destructive
        confirmText="Okay"
        cancelText={null}
        onConfirm={() => setErrorModal(null)}
        onClose={() => setErrorModal(null)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  headerBlock: {
    paddingHorizontal: SPACING.md,
    paddingTop: 14,
    paddingBottom: 12,
    backgroundColor: COLORS.background,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerInner: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 12,
  },
  kicker: {
    fontFamily: FONTS.sansBold,
    fontSize: 10,
    letterSpacing: 1.2,
    color: COLORS.accent,
    marginBottom: 2,
  },
  topTitle: {
    fontFamily: FONTS.displaySemiBold,
    fontSize: 22,
    lineHeight: 28,
    color: COLORS.dark,
  },
  publishBtn: {
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    borderRadius: 12,
    flexShrink: 0,
  },
  publishText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    color: COLORS.surface,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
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
    paddingHorizontal: 14,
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
  listContent: {
    padding: SPACING.md,
    paddingBottom: 60,
  },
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
    marginBottom: 14,
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 10,
  },
  authorTap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  authorName: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 14.5,
    color: COLORS.dark,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  status: { fontFamily: FONTS.sansBold, fontSize: 10.5, letterSpacing: 0.4 },
  title: {
    fontFamily: FONTS.displaySemiBold,
    fontSize: 18,
    lineHeight: 24,
    color: COLORS.dark,
  },
  meta: { ...TYPOGRAPHY.caption, color: COLORS.textSecondary, marginTop: 2 },
  body: {
    ...TYPOGRAPHY.body,
    fontSize: 14.5,
    lineHeight: 21,
    color: COLORS.dark,
    marginTop: 8,
  },
  readMoreBtn: {
    marginTop: 6,
    alignSelf: 'flex-start',
  },
  readMoreText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    color: COLORS.primary,
  },
  outcomeBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  outcomeLabel: {
    fontFamily: FONTS.sansBold,
    fontSize: 10.5,
    letterSpacing: 0.7,
    color: COLORS.accent,
    marginBottom: 3,
  },
  outcomeText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.dark,
  },
  skillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  skillPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: COLORS.surfaceMuted,
  },
  skillPillText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    color: COLORS.dark,
  },
  moreSkillsText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginTop: 14,
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  statsText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12.5,
    color: COLORS.textSecondary,
  },
  commentTriggerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primarySoft,
  },
  commentTriggerText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    color: COLORS.primary,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  formScroll: {
    padding: SPACING.md,
    paddingBottom: 60,
  },
  formCard: {
    padding: 20,
    borderRadius: 18,
  },
  formSection: {
    fontFamily: FONTS.sansBold,
    fontSize: 11,
    letterSpacing: 1,
    color: COLORS.accent,
    marginBottom: 12,
  },
});
