import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from './UI';
import { api } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { COLORS, FONTS, RADIUS, SPACING, TYPOGRAPHY } from '../theme/tokens';

interface CommentRow {
  id: string;
  content: string;
  createdAt: string;
  author: {
    id: string;
    profile?: {
      fullName?: string;
      avatarUrl?: string | null;
      profession?: string | null;
    } | null;
  };
  replies?: CommentRow[];
}

function formatCommentTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h`;
  return new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

const QUICK_EMOJIS = ['☕', '🔥', '👏', '💡', '❤️', '🙌'];

export function FeedCommentsModal({
  visible,
  targetType,
  targetId,
  title,
  onClose,
  onCommentAdded,
  onCommentDeleted,
  onCommentsLoaded,
  onPressAuthor,
}: {
  visible: boolean;
  targetType: 'STORY' | 'PROBLEM';
  targetId: string | null;
  title: string;
  onClose: () => void;
  onCommentAdded: (targetId: string) => void;
  onCommentDeleted?: (targetId: string, removedCount: number) => void;
  onCommentsLoaded?: (targetId: string, count: number) => void;
  onPressAuthor?: (authorId: string) => void;
}) {
  const me = useAuthStore((s) => s.user);
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState('');
  const [replyingTo, setReplyingTo] = useState<{ id: string; authorName: string } | null>(null);
  const [editingComment, setEditingComment] = useState<{ id: string; parentId?: string } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const loadComments = useCallback(async () => {
    if (!targetId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      if (targetType === 'PROBLEM') {
        const res = await api.get(`/problems/${targetId}`);
        const rows = res.data?.data?.comments;
        const list = Array.isArray(rows) ? (rows as CommentRow[]) : [];
        setComments(list);
        onCommentsLoaded?.(targetId, list.length);
      } else {
        const res = await api.get('/comments', {
          params: { targetType, targetId },
        });
        const rows = res.data?.data;
        const list = Array.isArray(rows) ? (rows as CommentRow[]) : [];
        setComments(list);
        const total = list.reduce(
          (acc, c) => acc + 1 + (c.replies?.length ?? 0),
          0,
        );
        onCommentsLoaded?.(targetId, total);
      }
    } catch {
      setErrorMsg('Unable to load comments right now.');
    } finally {
      setLoading(false);
    }
  }, [targetType, targetId]);

  useEffect(() => {
    if (visible && targetId) {
      void loadComments();
    } else {
      setDraft('');
      setReplyingTo(null);
      setEditingComment(null);
      setErrorMsg(null);
    }
  }, [visible, targetId, loadComments]);

  const handleSend = async () => {
    const rawContent = draft.trim();
    if (!rawContent || !targetId || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      if (editingComment) {
        if (targetType === 'PROBLEM') {
          await api.patch(`/problems/${targetId}/comments/${editingComment.id}`, {
            content: rawContent,
          });
          setComments((prev) =>
            prev.map((c) => (c.id === editingComment.id ? { ...c, content: rawContent } : c)),
          );
        } else {
          let updatedId = editingComment.id;
          try {
            await api.patch(`/comments/${editingComment.id}`, {
              content: rawContent,
            });
          } catch (patchErr: unknown) {
            const status = (patchErr as { response?: { status?: number } })?.response?.status;
            if (status === 404 || status === 405) {
              await api.delete(`/comments/${editingComment.id}`);
              const recreated = await api.post('/comments', {
                targetType,
                targetId,
                content: rawContent,
                ...(editingComment.parentId ? { parentId: editingComment.parentId } : {}),
              });
              const newId = (recreated.data?.data as CommentRow | undefined)?.id;
              if (newId) updatedId = newId;
            } else {
              throw patchErr;
            }
          }
          setComments((prev) =>
            prev.map((c) => {
              if (c.id === editingComment.id) {
                return { ...c, id: updatedId, content: rawContent };
              }
              if (editingComment.parentId && c.id === editingComment.parentId) {
                return {
                  ...c,
                  replies: (c.replies ?? []).map((r) =>
                    r.id === editingComment.id ? { ...r, id: updatedId, content: rawContent } : r,
                  ),
                };
              }
              return c;
            }),
          );
        }
        setDraft('');
        setEditingComment(null);
        return;
      }

      if (targetType === 'PROBLEM') {
        const content = replyingTo
          ? `@${replyingTo.authorName} ${rawContent}`
          : rawContent;
        const res = await api.post(`/problems/${targetId}/comments`, { content });
        const created = res.data?.data as CommentRow | undefined;
        if (created?.id) {
          setComments((prev) => [...prev, created]);
        } else {
          await loadComments();
        }
      } else {
        const res = await api.post('/comments', {
          targetType,
          targetId,
          content: rawContent,
          ...(replyingTo ? { parentId: replyingTo.id } : {}),
        });
        const created = res.data?.data as CommentRow | undefined;
        if (created?.id && replyingTo) {
          setComments((prev) =>
            prev.map((c) =>
              c.id === replyingTo.id
                ? { ...c, replies: [...(c.replies ?? []), created] }
                : c,
            ),
          );
        } else if (created?.id) {
          setComments((prev) => [...prev, { ...created, replies: [] }]);
        } else {
          await loadComments();
        }
      }
      setDraft('');
      setReplyingTo(null);
      onCommentAdded(targetId);
    } catch {
      setErrorMsg(
        editingComment
          ? 'Could not update comment. Please try again.'
          : 'Could not post comment. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteComment = async (commentId: string, parentId?: string) => {
    if (!targetId || deletingId) return;
    setDeletingId(commentId);
    setErrorMsg(null);
    try {
      if (targetType === 'PROBLEM') {
        await api.delete(`/problems/${targetId}/comments/${commentId}`);
      } else {
        await api.delete(`/comments/${commentId}`);
      }

      let removedCount = 1;
      setComments((prev) => {
        if (parentId) {
          return prev.map((c) =>
            c.id === parentId
              ? { ...c, replies: (c.replies ?? []).filter((r) => r.id !== commentId) }
              : c,
          );
        }
        const target = prev.find((c) => c.id === commentId);
        removedCount = 1 + (target?.replies?.length ?? 0);
        return prev.filter((c) => c.id !== commentId);
      });

      if (editingComment?.id === commentId) {
        setEditingComment(null);
        setDraft('');
      }
      onCommentDeleted?.(targetId, removedCount);
    } catch {
      setErrorMsg('Could not delete comment. Please try again.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView style={styles.backdrop} behavior="padding">
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.headerTitle}>Discussion</Text>
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {title}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={10} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={COLORS.dark} />
            </TouchableOpacity>
          </View>

          {loading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator color={COLORS.primary} />
            </View>
          ) : errorMsg && comments.length === 0 ? (
            <View style={styles.centerBox}>
              <Text style={styles.errorText}>{errorMsg}</Text>
              <TouchableOpacity onPress={loadComments} style={styles.retryBtn}>
                <Text style={styles.retryText}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <FlatList
              data={comments}
              keyExtractor={(c) => c.id}
              contentContainerStyle={styles.listContent}
              ListEmptyComponent={
                <View style={styles.centerBox}>
                  <Text style={styles.emptyText}>No comments yet. Start the conversation.</Text>
                </View>
              }
              renderItem={({ item }) => (
                <View style={styles.commentGroup}>
                  <View style={styles.commentRow}>
                    <TouchableOpacity
                      activeOpacity={0.75}
                      onPress={() => {
                        if (item.author?.id && onPressAuthor) {
                          onClose();
                          onPressAuthor(item.author.id);
                        }
                      }}
                    >
                      <Avatar
                        name={item.author?.profile?.fullName}
                        uri={item.author?.profile?.avatarUrl}
                        size={34}
                      />
                    </TouchableOpacity>
                    <View style={{ flex: 1 }}>
                      <View style={styles.commentBody}>
                        <View style={styles.commentMeta}>
                          <TouchableOpacity
                            activeOpacity={0.75}
                            onPress={() => {
                              if (item.author?.id && onPressAuthor) {
                                onClose();
                                onPressAuthor(item.author.id);
                              }
                            }}
                          >
                            <Text style={styles.commentAuthor}>
                              {item.author?.profile?.fullName || 'Member'}
                            </Text>
                          </TouchableOpacity>
                          <Text style={styles.commentTime}>
                            {formatCommentTime(item.createdAt)}
                          </Text>
                        </View>
                        <Text style={styles.commentText}>{item.content}</Text>
                      </View>
                      <View style={styles.commentActionsRow}>
                        <TouchableOpacity
                          onPress={() => {
                            setEditingComment(null);
                            setReplyingTo({
                              id: item.id,
                              authorName: item.author?.profile?.fullName || 'Member',
                            });
                            inputRef.current?.focus();
                          }}
                          style={styles.replyBtn}
                          hitSlop={6}
                        >
                          <Text style={styles.replyBtnText}>Reply</Text>
                        </TouchableOpacity>

                        {item.author?.id === me?.id ? (
                          <>
                            <TouchableOpacity
                              onPress={() => {
                                setReplyingTo(null);
                                setEditingComment({ id: item.id });
                                setDraft(item.content);
                                inputRef.current?.focus();
                              }}
                              style={styles.replyBtn}
                              hitSlop={6}
                            >
                              <Text style={styles.editBtnText}>Edit</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              onPress={() => void handleDeleteComment(item.id)}
                              disabled={deletingId === item.id}
                              style={styles.replyBtn}
                              hitSlop={6}
                            >
                              <Text style={styles.deleteBtnText}>
                                {deletingId === item.id ? 'Deleting...' : 'Delete'}
                              </Text>
                            </TouchableOpacity>
                          </>
                        ) : null}
                      </View>
                    </View>
                  </View>

                  {(item.replies ?? []).length > 0 ? (
                    <View style={styles.repliesList}>
                      {(item.replies ?? []).map((reply) => (
                        <View key={reply.id} style={styles.replyRow}>
                          <TouchableOpacity
                            activeOpacity={0.75}
                            onPress={() => {
                              if (reply.author?.id && onPressAuthor) {
                                onClose();
                                onPressAuthor(reply.author.id);
                              }
                            }}
                          >
                            <Avatar
                              name={reply.author?.profile?.fullName}
                              uri={reply.author?.profile?.avatarUrl}
                              size={28}
                            />
                          </TouchableOpacity>
                          <View style={{ flex: 1 }}>
                            <View style={styles.commentBody}>
                              <View style={styles.commentMeta}>
                                <TouchableOpacity
                                  activeOpacity={0.75}
                                  onPress={() => {
                                    if (reply.author?.id && onPressAuthor) {
                                      onClose();
                                      onPressAuthor(reply.author.id);
                                    }
                                  }}
                                >
                                  <Text style={styles.commentAuthor}>
                                    {reply.author?.profile?.fullName || 'Member'}
                                  </Text>
                                </TouchableOpacity>
                                <Text style={styles.commentTime}>
                                  {formatCommentTime(reply.createdAt)}
                                </Text>
                              </View>
                              <Text style={styles.commentText}>{reply.content}</Text>
                            </View>
                            {reply.author?.id === me?.id ? (
                              <View style={styles.commentActionsRow}>
                                <TouchableOpacity
                                  onPress={() => {
                                    setReplyingTo(null);
                                    setEditingComment({ id: reply.id, parentId: item.id });
                                    setDraft(reply.content);
                                    inputRef.current?.focus();
                                  }}
                                  style={styles.replyBtn}
                                  hitSlop={6}
                                >
                                  <Text style={styles.editBtnText}>Edit</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                  onPress={() => void handleDeleteComment(reply.id, item.id)}
                                  disabled={deletingId === reply.id}
                                  style={styles.replyBtn}
                                  hitSlop={6}
                                >
                                  <Text style={styles.deleteBtnText}>
                                    {deletingId === reply.id ? 'Deleting...' : 'Delete'}
                                  </Text>
                                </TouchableOpacity>
                              </View>
                            ) : null}
                          </View>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>
              )}
            />
          )}

          {errorMsg && comments.length > 0 ? (
            <Text style={[styles.errorText, { paddingHorizontal: 16, paddingBottom: 6 }]}>
              {errorMsg}
            </Text>
          ) : null}

          <View style={styles.emojiBar}>
            {QUICK_EMOJIS.map((emoji) => (
              <TouchableOpacity
                key={emoji}
                onPress={() => setDraft((prev) => `${prev}${emoji}`)}
                style={styles.emojiBtn}
                activeOpacity={0.7}
              >
                <Text style={styles.emojiText}>{emoji}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {editingComment ? (
            <View style={styles.replyingBanner}>
              <Text style={styles.replyingText}>Editing comment</Text>
              <TouchableOpacity
                onPress={() => {
                  setEditingComment(null);
                  setDraft('');
                }}
                hitSlop={8}
              >
                <Ionicons name="close-circle" size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>
          ) : replyingTo ? (
            <View style={styles.replyingBanner}>
              <Text style={styles.replyingText}>
                Replying to <Text style={{ fontFamily: FONTS.sansSemiBold }}>{replyingTo.authorName}</Text>
              </Text>
              <TouchableOpacity onPress={() => setReplyingTo(null)} hitSlop={8}>
                <Ionicons name="close-circle" size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>
          ) : null}

          <View style={styles.composer}>
            <TextInput
              ref={inputRef}
              value={draft}
              onChangeText={setDraft}
              placeholder={
                replyingTo
                  ? `Reply to ${replyingTo.authorName}...`
                  : 'Add a thoughtful comment...'
              }
              placeholderTextColor={COLORS.textSecondary}
              style={styles.input}
              multiline
              maxLength={2000}
            />
            <TouchableOpacity
              onPress={handleSend}
              disabled={!draft.trim() || submitting}
              style={[
                styles.sendBtn,
                (!draft.trim() || submitting) && styles.sendBtnDisabled,
              ]}
            >
              {submitting ? (
                <ActivityIndicator size="small" color={COLORS.surface} />
              ) : (
                <Ionicons name="arrow-up" size={18} color={COLORS.surface} />
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '82%',
    minHeight: 360,
    paddingBottom: SPACING.md,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    alignSelf: 'center',
    marginTop: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 12,
  },
  headerTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.dark,
  },
  headerSubtitle: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    padding: 20,
    gap: 16,
  },
  centerBox: {
    padding: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  errorText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    color: COLORS.error,
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primarySoft,
  },
  retryText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    color: COLORS.primary,
  },
  commentGroup: {
    gap: 8,
  },
  commentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  commentActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 4,
    marginLeft: 4,
  },
  replyBtn: {
    alignSelf: 'flex-start',
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  replyBtnText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    color: COLORS.primary,
  },
  editBtnText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  deleteBtnText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    color: COLORS.error,
  },
  repliesList: {
    marginLeft: 28,
    paddingLeft: 12,
    borderLeftWidth: 2,
    borderLeftColor: COLORS.border,
    gap: 10,
  },
  replyRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  replyingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 6,
    backgroundColor: COLORS.primarySoft,
  },
  replyingText: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12.5,
    color: COLORS.primary,
  },
  commentBody: {
    flex: 1,
    backgroundColor: COLORS.background,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  commentMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  commentAuthor: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    color: COLORS.dark,
  },
  commentTime: {
    fontFamily: FONTS.sansRegular,
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  commentText: {
    ...TYPOGRAPHY.body,
    fontSize: 13.5,
    color: COLORS.dark,
    lineHeight: 19,
  },
  emojiBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  emojiBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: COLORS.background,
  },
  emojiText: {
    fontSize: 18,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 6,
  },
  input: {
    flex: 1,
    minHeight: 42,
    maxHeight: 100,
    backgroundColor: COLORS.background,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontFamily: FONTS.sansRegular,
    fontSize: 14,
    color: COLORS.dark,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    opacity: 0.45,
  },
});
