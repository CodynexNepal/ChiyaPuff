import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  FlatList,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { Ionicons } from '@expo/vector-icons';
import { Button, EmptyState, Input } from '../components/UI';
import { CustomModal } from '../components/CustomModal';
import { FeedCard } from '../components/FeedCard';
import { FeedCommentsModal } from '../components/FeedCommentsModal';
import { PostAnalyticsModal } from '../components/PostAnalyticsModal';
import { InfiniteScrollFooter } from '../components/PaginationBar';
import { CardListSkeleton } from '../components/Skeleton';
import { api } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useRealtimeStore } from '../store/realtimeStore';
import { COLORS, FONTS, RADIUS, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { FeedItem, ProblemItem, StoryItem } from '../types';

const BOOKMARKS_KEY = 'chiya_guff_feed_bookmarks';

type FeedTab = 'chronological' | 'interests' | 'trending' | 'following';
type FeedTypeFilter = 'ALL' | 'STORY' | 'PROBLEM' | 'SAVED';

const FEED_TABS: Array<{ key: FeedTab; label: string }> = [
  { key: 'chronological', label: 'Latest' },
  { key: 'interests', label: 'Recommended' },
  { key: 'trending', label: 'Trending' },
  { key: 'following', label: 'Following' },
];

const TYPE_FILTERS: Array<{ key: FeedTypeFilter; label: string }> = [
  { key: 'ALL', label: 'All' },
  { key: 'STORY', label: 'Tea Stories' },
  { key: 'PROBLEM', label: 'Problems' },
  { key: 'SAVED', label: 'Saved' },
];

export function FeedScreen({
  navigation,
}: {
  navigation: { navigate: (s: string, p?: Record<string, unknown>) => void };
}) {
  const me = useAuthStore((s) => s.user);
  const [tab, setTab] = useState<FeedTab>('chronological');
  const [typeFilter, setTypeFilter] = useState<FeedTypeFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [items, setItems] = useState<FeedItem[]>([]);
  const [followingCount, setFollowingCount] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [bookmarks, setBookmarks] = useState<Record<string, boolean>>({});
  const [followBusyMap, setFollowBusyMap] = useState<Record<string, boolean>>({});

  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [menuTarget, setMenuTarget] = useState<FeedItem | null>(null);
  const [analyticsTarget, setAnalyticsTarget] = useState<FeedItem | null>(null);
  const [commentsTarget, setCommentsTarget] = useState<FeedItem | null>(null);
  const [reportTarget, setReportTarget] = useState<FeedItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FeedItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [editTarget, setEditTarget] = useState<FeedItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [noticeModal, setNoticeModal] = useState<{
    title: string;
    message: string;
    icon: keyof typeof Ionicons.glyphMap;
    destructive?: boolean;
  } | null>(null);

  const listRef = useRef<FlatList<FeedItem>>(null);
  const seenImpressionsRef = useRef<Set<string>>(new Set());
  const pendingQueueRef = useRef<
    Array<{ targetType: 'STORY' | 'PROBLEM'; targetId: string; dwellMs: number; viewportPct: number; eventKey: string }>
  >([]);
  const viewabilityConfigRef = useRef({
    itemVisiblePercentThreshold: 50,
    minimumViewTime: 1000,
  });
  const feedVersion = useRealtimeStore((s) => s.versions.feed);

  useEffect(() => {
    SecureStore.getItemAsync(BOOKMARKS_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw) as Record<string, boolean>;
        if (parsed && typeof parsed === 'object') setBookmarks(parsed);
      })
      .catch(() => {
        // ignore storage errors
      });
  }, []);

  const loadFeed = useCallback(
    async (isRefresh = false, nextPage?: number) => {
      const isLoadMore = Boolean(nextPage && nextPage > 1);
      const targetPage = isLoadMore ? nextPage! : 1;
      if (isLoadMore) setLoadingMore(true);
      else if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setLoadError(false);
      try {
        const apiTab = tab === 'trending' ? 'chronological' : tab;
        const res = await api.get('/feed', {
          params: {
            tab: apiTab,
            page: targetPage,
            limit: tab === 'trending' ? 25 : 10,
          },
        });
        const rawItems = (res.data.data || []) as FeedItem[];
        if (isLoadMore) {
          setItems((prev) => {
            const seen = new Set(prev.map((it) => `${it.itemType}:${it.id}`));
            return [
              ...prev,
              ...rawItems.filter((it) => !seen.has(`${it.itemType}:${it.id}`)),
            ];
          });
        } else {
          setItems(rawItems);
        }
        setPage(targetPage);
        if (typeof res.data.meta?.followingCount === 'number') {
          setFollowingCount(res.data.meta.followingCount);
        }
        if (res.data.meta) {
          setTotalPages(res.data.meta.totalPages || 1);
        }

        // Hydrate comment counts for items if the live API response omits commentsCount
        const missingCounts = rawItems.filter(
          (it) => it.itemType === 'STORY' && typeof it.commentsCount !== 'number',
        );
        if (missingCounts.length > 0) {
          void Promise.all(
            missingCounts.map(async (it) => {
              try {
                const cRes = await api.get('/comments', {
                  params: { targetType: 'STORY', targetId: it.id },
                });
                const rows = Array.isArray(cRes.data?.data)
                  ? (cRes.data.data as Array<{ replies?: unknown[] }>)
                  : [];
                const count = rows.reduce(
                  (acc, c) => acc + 1 + (c.replies?.length ?? 0),
                  0,
                );
                return { id: it.id, count };
              } catch {
                return null;
              }
            }),
          ).then((results) => {
            const countMap = new Map<string, number>();
            for (const r of results) {
              if (r) countMap.set(r.id, r.count);
            }
            if (countMap.size > 0) {
              setItems((curr) =>
                curr.map((it) =>
                  countMap.has(it.id)
                    ? { ...it, commentsCount: countMap.get(it.id)! }
                    : it,
                ),
              );
            }
          });
        }
      } catch {
        setLoadError(true);
        if (!isRefresh && !isLoadMore) setItems([]);
      } finally {
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    },
    [tab],
  );

  const handleLoadMore = useCallback(() => {
    if (typeFilter === 'SAVED' || loading || refreshing || loadingMore || page >= totalPages) {
      return;
    }
    void loadFeed(false, page + 1);
  }, [typeFilter, loading, refreshing, loadingMore, page, totalPages, loadFeed]);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed, feedVersion]);

  useFocusEffect(
    useCallback(() => {
      void loadFeed(true);
    }, [loadFeed]),
  );

  const displayedItems = useMemo(() => {
    let list = items;
    if (typeFilter === 'SAVED') {
      list = list.filter((it) => Boolean(bookmarks[it.id]));
    } else if (typeFilter !== 'ALL') {
      list = list.filter((it) => it.itemType === typeFilter);
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter((it) => {
        const p = it.payload as StoryItem & ProblemItem;
        const text =
          it.itemType === 'STORY'
            ? `${p.title} ${p.summary || ''} ${p.content || ''}`
            : `${p.title} ${p.description || ''} ${(p.requiredSkills || []).join(' ')}`;
        return (
          text.toLowerCase().includes(q) ||
          (p.author?.profile?.fullName || '').toLowerCase().includes(q)
        );
      });
    }

    if (tab === 'trending') {
      return [...list].sort((a, b) => {
        const scoreA = a.reactions.likes * 2 + (a.commentsCount ?? 0) * 3 - a.reactions.dislikes;
        const scoreB = b.reactions.likes * 2 + (b.commentsCount ?? 0) * 3 - b.reactions.dislikes;
        if (scoreB !== scoreA) return scoreB - scoreA;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
    }

    return list;
  }, [items, typeFilter, bookmarks, searchQuery, tab]);

  const trackEngagement = useCallback(
    (
      targetType: 'STORY' | 'PROBLEM',
      targetId: string,
      eventType: 'CLICK' | 'SHARE' | 'SAVE' | 'PROFILE_VISIT',
    ) => {
      void api.post('/analytics/events', { targetType, targetId, eventType }).catch(() => {
        // non-blocking telemetry
      });
    },
    [],
  );

  const toggleBookmark = useCallback(
    (id: string) => {
      const target = items.find((i) => i.id === id);
      if (target && !bookmarks[id]) {
        trackEngagement(target.itemType, target.id, 'SAVE');
      }
      setBookmarks((curr) => {
        const next = { ...curr, [id]: !curr[id] };
        if (!next[id]) delete next[id];
        void SecureStore.setItemAsync(BOOKMARKS_KEY, JSON.stringify(next)).catch(() => {});
        return next;
      });
    },
    [items, bookmarks, trackEngagement],
  );

  const toggleExpand = useCallback(
    (id: string) => {
      const target = items.find((i) => i.id === id);
      if (target && !expandedIds[id]) {
        trackEngagement(target.itemType, target.id, 'CLICK');
      }
      setExpandedIds((curr) => ({ ...curr, [id]: !curr[id] }));
    },
    [items, expandedIds, trackEngagement],
  );

  const toggleFollow = useCallback(async (authorId: string, currentlyFollowing: boolean) => {
    setFollowBusyMap((prev) => ({ ...prev, [authorId]: true }));
    setItems((curr) =>
      curr.map((it) => {
        const p = it.payload as StoryItem & ProblemItem;
        return p.author?.id === authorId ? { ...it, isFollowingAuthor: !currentlyFollowing } : it;
      }),
    );
    try {
      if (currentlyFollowing) {
        await api.delete(`/follows/${authorId}`);
      } else {
        await api.post(`/follows/${authorId}`);
      }
    } catch {
      setItems((curr) =>
        curr.map((it) => {
          const p = it.payload as StoryItem & ProblemItem;
          return p.author?.id === authorId ? { ...it, isFollowingAuthor: currentlyFollowing } : it;
        }),
      );
    } finally {
      setFollowBusyMap((prev) => ({ ...prev, [authorId]: false }));
    }
  }, []);

  const toggleReaction = useCallback(async (item: FeedItem, nextType: 'LIKE' | 'DISLIKE') => {
    const prev = item.reactions;
    const isSame = prev.myReaction === nextType;

    const optimistic = {
      likes:
        prev.likes +
        (nextType === 'LIKE' ? (isSame ? -1 : 1) : prev.myReaction === 'LIKE' ? -1 : 0),
      dislikes:
        prev.dislikes +
        (nextType === 'DISLIKE' ? (isSame ? -1 : 1) : prev.myReaction === 'DISLIKE' ? -1 : 0),
      myReaction: isSame ? null : nextType,
    };

    setItems((curr) =>
      curr.map((it) => (it.id === item.id ? { ...it, reactions: optimistic } : it)),
    );

    try {
      if (isSame) {
        await api.delete('/reactions', {
          data: { targetType: item.itemType, targetId: item.id },
        });
      } else {
        await api.put('/reactions', {
          targetType: item.itemType,
          targetId: item.id,
          type: nextType,
        });
      }
    } catch {
      setItems((curr) =>
        curr.map((it) => (it.id === item.id ? { ...it, reactions: prev } : it)),
      );
      setNoticeModal({
        title: 'Reaction failed',
        message: 'Could not update your reaction right now.',
        icon: 'alert-circle-outline',
        destructive: true,
      });
    }
  }, []);

  const confirmReport = async () => {
    if (!reportTarget) return;
    try {
      await api.post('/reports', {
        targetType: reportTarget.itemType,
        targetId: reportTarget.id,
        reason: 'Inappropriate or off-topic content',
      });
      setReportTarget(null);
      setNoticeModal({
        title: 'Report submitted',
        message: 'Our moderation team will review this post.',
        icon: 'checkmark-circle-outline',
      });
    } catch {
      setReportTarget(null);
      setNoticeModal({
        title: 'Report failed',
        message: 'Could not submit report right now.',
        icon: 'alert-circle-outline',
        destructive: true,
      });
    }
  };

  const openEdit = (item: FeedItem) => {
    const payload = item.payload as StoryItem & ProblemItem;
    setEditTarget(item);
    setEditTitle(payload.title || '');
    setEditBody(item.itemType === 'STORY' ? payload.summary || '' : payload.description || '');
  };

  const saveEdit = async () => {
    if (!editTarget || !editTitle.trim() || !editBody.trim()) return;
    setSavingEdit(true);
    try {
      if (editTarget.itemType === 'STORY') {
        await api.patch(`/stories/${editTarget.id}`, {
          title: editTitle.trim(),
          summary: editBody.trim(),
        });
      } else {
        await api.patch(`/problems/${editTarget.id}`, {
          title: editTitle.trim(),
          description: editBody.trim(),
        });
      }
      setItems((curr) =>
        curr.map((it) =>
          it.id === editTarget.id
            ? {
                ...it,
                payload: {
                  ...it.payload,
                  title: editTitle.trim(),
                  ...(editTarget.itemType === 'STORY'
                    ? { summary: editBody.trim() }
                    : { description: editBody.trim() }),
                },
              }
            : it,
        ),
      );
      setEditTarget(null);
    } catch {
      setNoticeModal({
        title: 'Update failed',
        message: 'Could not save your changes right now.',
        icon: 'alert-circle-outline',
        destructive: true,
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const endpoint =
        deleteTarget.itemType === 'STORY'
          ? `/stories/${deleteTarget.id}`
          : `/problems/${deleteTarget.id}`;
      await api.delete(endpoint);
      setItems((curr) => curr.filter((it) => it.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch {
      setDeleteTarget(null);
      setNoticeModal({
        title: 'Delete failed',
        message: 'Could not delete this post right now.',
        icon: 'alert-circle-outline',
        destructive: true,
      });
    } finally {
      setDeleting(false);
    }
  };

  const handlePressAuthor = useCallback(
    (authorId: string) => {
      if (authorId === me?.id) navigation.navigate('Main', { screen: 'Profile' });
      else navigation.navigate('UserProfile', { userId: authorId });
    },
    [me?.id, navigation],
  );

  const handleShare = useCallback((title: string) => {
    void Share.share({ message: `Check out "${title}" on Cup of Tea` });
  }, []);

  const flushImpressions = useCallback(() => {
    const batch = pendingQueueRef.current.splice(0, 30);
    if (batch.length === 0) return;
    void api.post('/analytics/impressions/batch', { items: batch }).catch(() => {
      // non-blocking telemetry
    });
  }, []);

  useEffect(() => {
    const timer = setInterval(flushImpressions, 2000);
    return () => {
      clearInterval(timer);
      flushImpressions();
    };
  }, [flushImpressions]);

  const handleViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: Array<{ item: FeedItem }> }) => {
      for (const v of viewableItems) {
        const it = v.item;
        if (!it) continue;
        const key = `${it.itemType}:${it.id}`;
        if (seenImpressionsRef.current.has(key)) continue;
        seenImpressionsRef.current.add(key);
        pendingQueueRef.current.push({
          targetType: it.itemType,
          targetId: it.id,
          dwellMs: 1000,
          viewportPct: 50,
          eventKey: `${key}:${Date.now()}`,
        });
      }
    },
  ).current;

  const menuPayload = menuTarget
    ? (menuTarget.payload as StoryItem & ProblemItem)
    : null;
  const menuIsMine = Boolean(menuPayload?.author?.id === me?.id);

  return (
    <View style={styles.container}>
      {/* Sticky Editorial Header */}
      <View style={styles.headerOuter}>
        <View style={styles.headerInner}>
          <View style={styles.headerTopRow}>
            <View style={styles.headerTitleCol}>
              <Text style={styles.kicker}>COMMUNITY JOURNAL</Text>
              <Text style={styles.pageTitle}>Stories &amp; Ideas</Text>
            </View>

            <TouchableOpacity
              onPress={() => navigation.navigate('CreateStory')}
              activeOpacity={0.85}
              style={styles.shareStoryBtn}
            >
              <Ionicons name="add" size={16} color={COLORS.surface} />
              <Text style={styles.shareStoryText}>New Story</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.searchBar}>
            <Ionicons name="search-outline" size={16} color={COLORS.textSecondary} />
            <TextInput
              value={searchQuery}
              onChangeText={(text) => {
                setPage(1);
                setSearchQuery(text);
              }}
              placeholder="Search stories, problems, topics"
              placeholderTextColor={COLORS.textSecondary}
              style={styles.searchInput}
              returnKeyType="search"
            />
            {searchQuery ? (
              <TouchableOpacity
                onPress={() => {
                  setPage(1);
                  setSearchQuery('');
                }}
                hitSlop={8}
              >
                <Ionicons name="close-circle" size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            ) : null}
          </View>

          {/* Feed Tabs */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabsRow}
          >
            {FEED_TABS.map((t) => {
              const active = tab === t.key;
              return (
                <TouchableOpacity
                  key={t.key}
                  onPress={() => {
                    setPage(1);
                    setTab(t.key);
                  }}
                  style={[styles.tabPill, active && styles.tabPillActive]}
                >
                  <Text style={[styles.tabText, active && styles.tabTextActive]}>
                    {t.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Content Type Filters */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filtersRow}
          >
            {TYPE_FILTERS.map((f) => {
              const active = typeFilter === f.key;
              return (
                <TouchableOpacity
                  key={f.key}
                  onPress={() => {
                    setPage(1);
                    setTypeFilter(f.key);
                  }}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                >
                  <Text style={[styles.filterText, active && styles.filterTextActive]}>
                    {f.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      </View>

      <FlatList
        ref={listRef}
        data={displayedItems}
        keyExtractor={(item) => `${item.itemType}-${item.id}`}
        contentContainerStyle={styles.list}
        viewabilityConfig={viewabilityConfigRef.current}
        onViewableItemsChanged={handleViewableItemsChanged}
        onEndReached={handleLoadMore}
        onEndReachedThreshold={0.4}
        ListFooterComponent={
          typeFilter !== 'SAVED' ? (
            <View style={styles.paginationWrap}>
              <InfiniteScrollFooter
                loadingMore={loadingMore}
                hasMore={page < totalPages}
                itemCount={displayedItems.length}
              />
            </View>
          ) : undefined
        }
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadFeed(true)} />}
        ListEmptyComponent={
          loading ? (
            <View style={styles.skeletonWrap}>
              <CardListSkeleton count={3} />
            </View>
          ) : loadError ? (
            <View style={styles.errorStateWrap}>
              <EmptyState
                icon="cloud-offline-outline"
                title="Could not load feed"
                subtitle="Check your internet connection and try again."
              />
              <Button
                title="Retry"
                onPress={() => void loadFeed()}
                style={styles.retryBtn}
              />
            </View>
          ) : (
            <View style={styles.emptyWrap}>
              <EmptyState
                icon={typeFilter === 'SAVED' ? 'bookmark-outline' : 'newspaper-outline'}
                title={
                  typeFilter === 'SAVED'
                    ? 'No saved posts yet'
                    : tab === 'following' && (followingCount ?? 0) > 0
                      ? 'No posts from people you follow yet'
                      : 'Your feed is quiet'
                }
                subtitle={
                  typeFilter === 'SAVED'
                    ? 'Tap the bookmark icon on any story or problem to save it for later.'
                    : tab === 'following' && (followingCount ?? 0) > 0
                      ? `You follow ${followingCount} ${followingCount === 1 ? 'person' : 'people'}. Their Tea Stories and Problems will appear here.`
                      : 'Follow builders or publish a Tea Story after your next meetup.'
                }
              />
            </View>
          )
        }
        renderItem={({ item, index }) => {
          const payload = item.payload as StoryItem & ProblemItem;
          const authorId = payload.author?.id;
          return (
            <FeedCard
              item={item}
              index={index}
              currentUserId={me?.id}
              isExpanded={Boolean(expandedIds[item.id])}
              isBookmarked={Boolean(bookmarks[item.id])}
              followBusy={Boolean(authorId && followBusyMap[authorId])}
              onToggleExpand={toggleExpand}
              onPressAuthor={handlePressAuthor}
              onToggleFollow={toggleFollow}
              onOpenMenu={setMenuTarget}
              onPressImage={setPreviewImageUrl}
              onToggleReaction={toggleReaction}
              onOpenComments={setCommentsTarget}
              onToggleBookmark={toggleBookmark}
              onShare={handleShare}
              onViewAnalytics={setAnalyticsTarget}
            />
          );
        }}
      />

      {/* Three-dot Action Sheet */}
      <Modal
        visible={menuTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuTarget(null)}
      >
        <Pressable style={styles.menuBackdrop} onPress={() => setMenuTarget(null)}>
          <View style={styles.menuSheet}>
            {menuIsMine ? (
              <>
                <TouchableOpacity
                  style={styles.menuRow}
                  onPress={() => {
                    const target = menuTarget;
                    setMenuTarget(null);
                    if (target) setAnalyticsTarget(target);
                  }}
                >
                  <Ionicons name="bar-chart-outline" size={19} color={COLORS.primary} />
                  <Text style={styles.menuRowText}>View analytics</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.menuRow}
                  onPress={() => {
                    const target = menuTarget;
                    setMenuTarget(null);
                    if (target) openEdit(target);
                  }}
                >
                  <Ionicons name="create-outline" size={19} color={COLORS.dark} />
                  <Text style={styles.menuRowText}>Edit post</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.menuRow}
                  onPress={() => {
                    const target = menuTarget;
                    setMenuTarget(null);
                    if (target) setDeleteTarget(target);
                  }}
                >
                  <Ionicons name="trash-outline" size={19} color={COLORS.error} />
                  <Text style={[styles.menuRowText, { color: COLORS.error }]}>Delete post</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                {menuPayload?.author?.id ? (
                  <TouchableOpacity
                    style={styles.menuRow}
                    onPress={() => {
                      const authorId = menuPayload.author.id;
                      setMenuTarget(null);
                      handlePressAuthor(authorId);
                    }}
                  >
                    <Ionicons name="person-outline" size={19} color={COLORS.dark} />
                    <Text style={styles.menuRowText}>View author profile</Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity
                  style={styles.menuRow}
                  onPress={() => {
                    const title = menuPayload?.title || 'Cup of Tea';
                    setMenuTarget(null);
                    handleShare(title);
                  }}
                >
                  <Ionicons name="share-outline" size={19} color={COLORS.dark} />
                  <Text style={styles.menuRowText}>Share post</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.menuRow}
                  onPress={() => {
                    const target = menuTarget;
                    setMenuTarget(null);
                    if (target) setReportTarget(target);
                  }}
                >
                  <Ionicons name="flag-outline" size={19} color={COLORS.error} />
                  <Text style={[styles.menuRowText, { color: COLORS.error }]}>Report post</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </Pressable>
      </Modal>

      <PostAnalyticsModal
        visible={analyticsTarget !== null}
        targetType={analyticsTarget?.itemType ?? 'STORY'}
        postId={analyticsTarget?.id ?? null}
        onClose={() => setAnalyticsTarget(null)}
      />

      {/* Comments Sheet */}
      <FeedCommentsModal
        visible={commentsTarget !== null}
        targetType={commentsTarget?.itemType ?? 'STORY'}
        targetId={commentsTarget?.id ?? null}
        title={(commentsTarget?.payload as StoryItem & ProblemItem | undefined)?.title || ''}
        onClose={() => setCommentsTarget(null)}
        onPressAuthor={handlePressAuthor}
        onCommentAdded={(targetId) => {
          setItems((curr) =>
            curr.map((it) =>
              it.id === targetId
                ? { ...it, commentsCount: (it.commentsCount ?? 0) + 1 }
                : it,
            ),
          );
        }}
        onCommentDeleted={(targetId, removedCount) => {
          setItems((curr) =>
            curr.map((it) =>
              it.id === targetId
                ? {
                    ...it,
                    commentsCount: Math.max(0, (it.commentsCount ?? 0) - removedCount),
                  }
                : it,
            ),
          );
        }}
        onCommentsLoaded={(targetId, count) => {
          setItems((curr) =>
            curr.map((it) =>
              it.id === targetId ? { ...it, commentsCount: count } : it,
            ),
          );
        }}
      />

      <Modal
        visible={previewImageUrl !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewImageUrl(null)}
      >
        <Pressable style={styles.lightboxBackdrop} onPress={() => setPreviewImageUrl(null)}>
          <TouchableOpacity
            style={styles.lightboxClose}
            onPress={() => setPreviewImageUrl(null)}
          >
            <Ionicons name="close" size={24} color={COLORS.surface} />
          </TouchableOpacity>
          {previewImageUrl ? (
            <Image
              source={{ uri: previewImageUrl }}
              style={styles.lightboxImage}
              resizeMode="contain"
            />
          ) : null}
        </Pressable>
      </Modal>

      <Modal
        visible={editTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setEditTarget(null)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setEditTarget(null)}>
          <Pressable style={styles.editModalCard} onPress={() => {}}>
            <Text style={styles.editModalTitle}>
              Edit {editTarget?.itemType === 'STORY' ? 'Story' : 'Problem'}
            </Text>
            <Input label="Title" value={editTitle} onChangeText={setEditTitle} />
            <Input
              label={editTarget?.itemType === 'STORY' ? 'Summary' : 'Description'}
              value={editBody}
              onChangeText={setEditBody}
              multiline
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button
                title="Cancel"
                variant="outline"
                onPress={() => setEditTarget(null)}
                style={{ flex: 1 }}
              />
              <Button
                title="Save"
                onPress={saveEdit}
                loading={savingEdit}
                style={{ flex: 1 }}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <CustomModal
        visible={deleteTarget !== null}
        title="Delete post?"
        message="This will permanently remove your post from the feed."
        icon="trash-outline"
        destructive
        confirmText={deleting ? 'Deleting...' : 'Delete'}
        cancelText="Cancel"
        onConfirm={confirmDelete}
        onClose={() => setDeleteTarget(null)}
      />

      <CustomModal
        visible={reportTarget !== null}
        title="Report content?"
        message="Flag this post for moderation review?"
        icon="flag-outline"
        destructive
        confirmText="Report"
        cancelText="Cancel"
        onConfirm={confirmReport}
        onClose={() => setReportTarget(null)}
      />

      <CustomModal
        visible={noticeModal !== null}
        title={noticeModal?.title || ''}
        message={noticeModal?.message || ''}
        icon={noticeModal?.icon}
        destructive={noticeModal?.destructive}
        confirmText="OK"
        cancelText={null}
        onConfirm={() => setNoticeModal(null)}
        onClose={() => setNoticeModal(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  headerOuter: {
    backgroundColor: COLORS.background,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingTop: SPACING.md,
    paddingBottom: 10,
    paddingHorizontal: SPACING.md,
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
  },
  headerTitleCol: {
    flex: 1,
    minWidth: 0,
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
  },
  shareStoryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    flexShrink: 0,
  },
  shareStoryText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    color: COLORS.surface,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingHorizontal: 12,
    height: 42,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  searchInput: {
    flex: 1,
    fontFamily: FONTS.sansRegular,
    fontSize: 14,
    color: COLORS.dark,
  },
  tabsRow: {
    gap: 8,
    marginTop: 12,
  },
  tabPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tabPillActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  tabText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    color: COLORS.dark,
  },
  tabTextActive: {
    color: COLORS.surface,
  },
  filtersRow: {
    gap: 8,
    marginTop: 8,
  },
  filterChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: 'transparent',
  },
  filterChipActive: {
    backgroundColor: COLORS.primarySoft,
  },
  filterText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  filterTextActive: {
    fontFamily: FONTS.sansSemiBold,
    color: COLORS.primary,
  },
  list: {
    padding: SPACING.md,
    paddingBottom: 110,
  },
  paginationWrap: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  skeletonWrap: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  emptyWrap: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  errorStateWrap: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    alignItems: 'center',
  },
  retryBtn: {
    minWidth: 120,
    marginTop: 12,
  },
  menuBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.45)',
    justifyContent: 'flex-end',
    padding: SPACING.md,
  },
  menuSheet: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 12,
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 8,
  },
  menuRowText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 15,
    color: COLORS.dark,
  },
  lightboxBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(12, 12, 12, 0.94)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  lightboxClose: {
    position: 'absolute',
    top: 48,
    right: 20,
    zIndex: 10,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightboxImage: {
    width: '94%',
    height: '80%',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(16, 16, 16, 0.48)',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  editModalCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  editModalTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.dark,
    marginBottom: 12,
  },
});
