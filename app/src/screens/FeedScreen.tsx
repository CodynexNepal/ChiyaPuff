import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  FlatList,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Avatar, Button, EmptyState, Input } from '../components/UI';
import { CustomModal } from '../components/CustomModal';
import { PaginationBar } from '../components/PaginationBar';
import { CardListSkeleton } from '../components/Skeleton';
import { api, resolveMediaUrl } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useRealtimeStore } from '../store/realtimeStore';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { FeedItem, ProblemItem, StoryItem } from '../types';

function formatFeedDate(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function FeedScreen({
  navigation,
}: {
  navigation: { navigate: (s: string, p?: Record<string, unknown>) => void };
}) {
  const me = useAuthStore((s) => s.user);
  const [tab, setTab] = useState<'chronological' | 'following'>('chronological');
  const [items, setItems] = useState<FeedItem[]>([]);
  const [followingCount, setFollowingCount] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState<number | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const listRef = useRef<FlatList<FeedItem>>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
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
  const feedVersion = useRealtimeStore((s) => s.versions.feed);

  const loadFeed = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await api.get('/feed', { params: { tab, page, limit: 10 } });
      setItems(res.data.data || []);
      if (typeof res.data.meta?.followingCount === 'number') {
        setFollowingCount(res.data.meta.followingCount);
      }
      if (res.data.meta) {
        setTotalPages(res.data.meta.totalPages || 1);
        setTotalItems(res.data.meta.total);
      }
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [tab, page]);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed, feedVersion]);

  useFocusEffect(
    useCallback(() => {
      void loadFeed(true);
    }, [loadFeed]),
  );

  const toggleReaction = async (item: FeedItem, nextType: 'LIKE' | 'DISLIKE') => {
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
  };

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

  return (
    <View style={styles.container}>
      <View style={styles.headerBlock}>
        <Text style={styles.kicker}>COMMUNITY JOURNAL</Text>
        <Text style={styles.pageTitle}>Stories &amp; Ideas</Text>

        <View style={styles.controlsRow}>
          <View style={styles.segmented}>
            {(['chronological', 'following'] as const).map((t) => {
              const active = tab === t;
              return (
                <TouchableOpacity
                  key={t}
                  onPress={() => {
                    setPage(1);
                    setTab(t);
                  }}
                  style={[styles.segBtn, active && styles.segBtnActive]}
                >
                  <Text style={[styles.segText, active && { color: COLORS.surface }]}>
                    {t === 'chronological' ? 'Latest' : 'Following'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TouchableOpacity
            onPress={() => navigation.navigate('CreateStory')}
            activeOpacity={0.85}
            style={styles.shareStoryBtn}
          >
            <Ionicons name="add" size={17} color={COLORS.surface} />
            <Text style={styles.shareStoryText}>New Story</Text>
          </TouchableOpacity>
        </View>
      </View>

      <FlatList
        ref={listRef}
        data={items}
        keyExtractor={(item) => `${item.itemType}-${item.id}`}
        contentContainerStyle={styles.list}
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
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadFeed(true)} />}
        ListEmptyComponent={
          loading ? (
            <CardListSkeleton count={3} />
          ) : (
            <EmptyState
              icon="newspaper-outline"
              title={
                tab === 'following' && (followingCount ?? 0) > 0
                  ? 'No posts from people you follow yet'
                  : 'Your feed is quiet'
              }
              subtitle={
                tab === 'following' && (followingCount ?? 0) > 0
                  ? `You follow ${followingCount} ${followingCount === 1 ? 'person' : 'people'}. Their Guff Stories and Problems will appear here once they publish.`
                  : 'Follow builders or publish a Guff Story after your next meetup.'
              }
            />
          )
        }
        renderItem={({ item }) => {
          const isStory = item.itemType === 'STORY';
          const payload = item.payload as StoryItem & ProblemItem;
          const isMine = payload.author?.id === me?.id;
          const coverUrl = isStory ? resolveMediaUrl(payload.media?.[0]?.imageUrl) : undefined;
          const isExpanded = Boolean(expandedIds[item.id]);
          const fullText = isStory
            ? payload.content && payload.content !== payload.summary
              ? `${payload.summary}\n\n${payload.content}`
              : payload.summary
            : payload.description;
          const canExpand =
            (fullText?.length ?? 0) > 90 || (fullText?.includes('\n') ?? false);

          return (
            <View style={[styles.articleCard, SHADOWS.sm]}>
              <View style={styles.authorRow}>
                <TouchableOpacity
                  style={styles.authorTap}
                  activeOpacity={0.75}
                  onPress={() => {
                    if (!payload.author?.id) return;
                    if (payload.author.id === me?.id) {
                      navigation.navigate('Profile');
                    } else {
                      navigation.navigate('UserProfile', { userId: payload.author.id });
                    }
                  }}
                >
                  <Avatar
                    name={payload.author?.profile?.fullName}
                    uri={payload.author?.profile?.avatarUrl}
                    size={42}
                  />
                  <View style={{ flex: 1, marginLeft: 11 }}>
                    <View style={styles.authorNameRow}>
                      <Text style={styles.authorName} numberOfLines={1}>
                        {payload.author?.profile?.fullName || 'Member'}
                      </Text>
                      {payload.author?.isVerifiedProfile ? (
                        <Ionicons
                          name="checkmark-circle"
                          size={14}
                          color={COLORS.success}
                          style={{ marginLeft: 4 }}
                        />
                      ) : null}
                    </View>
                    <Text style={styles.meta} numberOfLines={1}>
                      {payload.author?.profile?.profession
                        ? `${payload.author.profile.profession} · `
                        : ''}
                      {formatFeedDate(item.createdAt)}
                    </Text>
                  </View>
                </TouchableOpacity>
                <View style={[styles.typePill, !isStory && { backgroundColor: COLORS.accentSoft }]}>
                  <Text style={[styles.typeText, !isStory && { color: COLORS.accent }]}>
                    {isStory ? 'Guff Story' : 'Problem'}
                  </Text>
                </View>
              </View>

              {coverUrl ? (
                <TouchableOpacity
                  onPress={() => setPreviewImageUrl(coverUrl)}
                  activeOpacity={0.92}
                  style={styles.coverWrap}
                >
                  <Image
                    source={{ uri: coverUrl }}
                    style={styles.coverImage}
                    resizeMode="cover"
                  />
                </TouchableOpacity>
              ) : null}

              <Text style={styles.title}>{payload.title}</Text>
              <Text style={styles.body} numberOfLines={isExpanded ? undefined : 3}>
                {fullText}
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

              {isStory && payload.collaborationOutcome ? (
                <View style={styles.outcomeBox}>
                  <Text style={styles.outcomeLabel}>OUTCOME</Text>
                  <Text style={styles.outcomeText}>
                    {payload.collaborationOutcome}
                  </Text>
                </View>
              ) : null}

              <View style={styles.actionsRow}>
                <TouchableOpacity
                  onPress={() => toggleReaction(item, 'LIKE')}
                  style={[
                    styles.reactionBtn,
                    item.reactions.myReaction === 'LIKE' && styles.reactionActive,
                  ]}
                >
                  <Ionicons
                    name={item.reactions.myReaction === 'LIKE' ? 'thumbs-up' : 'thumbs-up-outline'}
                    size={15}
                    color={item.reactions.myReaction === 'LIKE' ? COLORS.surface : COLORS.dark}
                  />
                  <Text
                    style={[
                      styles.reactionText,
                      item.reactions.myReaction === 'LIKE' && { color: COLORS.surface },
                    ]}
                  >
                    {item.reactions.likes}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => toggleReaction(item, 'DISLIKE')}
                  style={[
                    styles.reactionBtn,
                    item.reactions.myReaction === 'DISLIKE' && styles.reactionActive,
                  ]}
                >
                  <Ionicons
                    name={
                      item.reactions.myReaction === 'DISLIKE' ? 'thumbs-down' : 'thumbs-down-outline'
                    }
                    size={15}
                    color={item.reactions.myReaction === 'DISLIKE' ? COLORS.surface : COLORS.dark}
                  />
                  <Text
                    style={[
                      styles.reactionText,
                      item.reactions.myReaction === 'DISLIKE' && { color: COLORS.surface },
                    ]}
                  >
                    {item.reactions.dislikes}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() =>
                    Share.share({ message: `Check out "${payload.title}" on Chiya Puff` })
                  }
                  style={styles.reactionBtn}
                >
                  <Ionicons name="share-outline" size={15} color={COLORS.dark} />
                  <Text style={styles.reactionText}>Share</Text>
                </TouchableOpacity>

                {isMine ? (
                  <View style={{ marginLeft: 'auto', flexDirection: 'row', gap: 4 }}>
                    <TouchableOpacity
                      onPress={() => openEdit(item)}
                      style={{ padding: 6 }}
                      accessibilityLabel="Edit post"
                    >
                      <Ionicons name="create-outline" size={17} color={COLORS.primary} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setDeleteTarget(item)}
                      style={{ padding: 6 }}
                      accessibilityLabel="Delete post"
                    >
                      <Ionicons name="trash-outline" size={17} color={COLORS.error} />
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity
                    onPress={() => setReportTarget(item)}
                    style={{ marginLeft: 'auto', padding: 6 }}
                    accessibilityLabel="Report post"
                  >
                    <Ionicons name="flag-outline" size={16} color={COLORS.textSecondary} />
                  </TouchableOpacity>
                )}
              </View>
            </View>
          );
        }}
      />

      <Modal
        visible={previewImageUrl !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewImageUrl(null)}
      >
        <Pressable style={styles.previewBackdrop} onPress={() => setPreviewImageUrl(null)}>
          {previewImageUrl ? (
            <Image
              source={{ uri: previewImageUrl }}
              style={styles.previewImage}
              resizeMode="contain"
            />
          ) : null}
        </Pressable>
      </Modal>

      <CustomModal
        visible={reportTarget !== null}
        title="Report this post?"
        message="Our moderation team will review this content against Chiya Puff community guidelines."
        icon="flag-outline"
        confirmText="Submit Report"
        destructive
        onConfirm={confirmReport}
        onClose={() => setReportTarget(null)}
      />

      <CustomModal
        visible={deleteTarget !== null}
        title="Delete post?"
        message="This permanently removes your post from the community feed."
        icon="trash-outline"
        confirmText="Delete"
        destructive
        loading={deleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleteTarget(null)}
      />

      <CustomModal
        visible={noticeModal !== null}
        title={noticeModal?.title || ''}
        message={noticeModal?.message || ''}
        icon={noticeModal?.icon || 'information-circle-outline'}
        confirmText="Okay"
        cancelText={null}
        destructive={noticeModal?.destructive}
        onConfirm={() => setNoticeModal(null)}
        onClose={() => setNoticeModal(null)}
      />

      <Modal
        visible={editTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setEditTarget(null)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setEditTarget(null)}>
          <Pressable style={styles.editCard} onPress={() => undefined}>
            <Text style={styles.editHeading}>
              Edit {editTarget?.itemType === 'STORY' ? 'Guff Story' : 'Problem'}
            </Text>
            <Input label="Title" value={editTitle} onChangeText={setEditTitle} />
            <Input
              label={editTarget?.itemType === 'STORY' ? 'Summary' : 'Description'}
              value={editBody}
              onChangeText={setEditBody}
              multiline
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
              <Button
                title="Cancel"
                variant="outline"
                onPress={() => setEditTarget(null)}
                style={{ flex: 1, minHeight: 44 }}
              />
              <Button
                title="Save"
                loading={savingEdit}
                onPress={saveEdit}
                style={{ flex: 1, minHeight: 44 }}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  headerBlock: {
    paddingHorizontal: SPACING.md,
    paddingTop: 6,
    paddingBottom: 10,
  },
  kicker: { fontFamily: FONTS.sansBold, fontSize: 11, letterSpacing: 1, color: COLORS.accent },
  pageTitle: { ...TYPOGRAPHY.h1, color: COLORS.dark, marginTop: 4, marginBottom: 12 },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  segmented: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 3,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: 'center',
  },
  segBtnActive: { backgroundColor: COLORS.primary },
  segText: { fontFamily: FONTS.sansSemiBold, fontSize: 13, color: COLORS.textSecondary },
  shareStoryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    height: 40,
    borderRadius: 12,
  },
  shareStoryText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    color: COLORS.surface,
  },
  list: { paddingHorizontal: SPACING.md, paddingBottom: 110 },
  articleCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 18,
    marginTop: 14,
  },
  authorRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  authorTap: { flex: 1, flexDirection: 'row', alignItems: 'center', marginRight: 8 },
  authorNameRow: { flexDirection: 'row', alignItems: 'center' },
  authorName: { fontFamily: FONTS.sansBold, fontSize: 15, color: COLORS.dark, flexShrink: 1 },
  meta: { ...TYPOGRAPHY.caption, color: COLORS.textSecondary, marginTop: 2 },
  typePill: {
    backgroundColor: COLORS.successSoft,
    paddingHorizontal: 10,
    height: 24,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  typeText: {
    fontFamily: FONTS.sansBold,
    fontSize: 11,
    lineHeight: 13,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: COLORS.success,
  },
  coverWrap: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 16,
    marginBottom: 14,
    backgroundColor: COLORS.background,
    overflow: 'hidden',
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
  title: {
    fontFamily: FONTS.displaySemiBold,
    fontSize: 19.5,
    lineHeight: 26,
    color: COLORS.dark,
  },
  body: {
    ...TYPOGRAPHY.body,
    fontSize: 14.5,
    lineHeight: 21.5,
    color: COLORS.textSecondary,
    marginTop: 7,
  },
  readMoreBtn: {
    marginTop: 8,
    alignSelf: 'flex-start',
    paddingVertical: 4,
    paddingHorizontal: 11,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primarySoft,
  },
  readMoreText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12.5,
    color: COLORS.primary,
  },
  outcomeBox: {
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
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
    lineHeight: 18.5,
    color: COLORS.dark,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 8,
  },
  reactionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 32,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
  },
  reactionActive: { backgroundColor: COLORS.primary },
  reactionText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: COLORS.dark,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(16, 16, 16, 0.48)',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  editCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
  },
  editHeading: {
    ...TYPOGRAPHY.h2,
    color: COLORS.dark,
    marginBottom: 14,
  },
  previewBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  previewImage: {
    width: '100%',
    height: '80%',
  },
});
