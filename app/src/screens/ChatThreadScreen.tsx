import React, { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { Ionicons } from '@expo/vector-icons';
import { resolveMediaUrl } from '../services/api';
import { ChatThreadSkeleton } from '../components/Skeleton';
import { useAuthStore } from '../store/authStore';
import { ChatMessage, useMessagingStore } from '../store/messagingStore';
import { COLORS, FONTS, RADIUS, SPACING } from '../theme/tokens';

const QUICK_REACTIONS = ['👍', '❤️', '😂', '🔥', '👏'];
const COMPOSER_EMOJIS = ['😀', '😂', '❤️', '🔥', '👍', '🙏', '🎉', '☕', '💡', '👏', '😍', '🤔'];
const EMPTY_MESSAGES: ChatMessage[] = [];
const EMPTY_TYPING: string[] = [];

function formatLastSeen(iso?: string | null): string {
  if (!iso || new Date(iso).getTime() <= 0) return 'Inactive';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Last seen just now';
  if (diffSec < 3600) return `Last seen ${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `Last seen ${Math.floor(diffSec / 3600)}h ago`;
  return `Last seen ${new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' })}`;
}

export function ChatThreadScreen({
  route,
  navigation,
}: {
  route?: {
    params?: {
      conversationId: string;
      title?: string;
      peerOnline?: boolean;
      peerLastSeenAt?: string;
    };
  };
  navigation?: { setOptions: (opts: { title?: string }) => void };
}) {
  const { conversationId = '', title = 'Conversation', peerOnline, peerLastSeenAt } =
    route?.params ?? {};
  const me = useAuthStore((s) => s.user);
  const connected = useMessagingStore((s) => s.connected);
  const conversation = useMessagingStore((s) =>
    s.conversations.find((c) => c.conversationId === conversationId),
  );
  const isPeerOnline = conversation?.peerPresence
    ? conversation.peerPresence.status === 'ONLINE'
    : Boolean(peerOnline);
  const resolvedLastSeen = conversation?.peerPresence?.lastSeenAt || peerLastSeenAt;
  const messages = useMessagingStore((s) => s.messagesByConv[conversationId] ?? EMPTY_MESSAGES);
  const loadingMessages = useMessagingStore(
    (s) => Boolean(s.loadingMessagesByConv[conversationId]),
  );
  const typingUsers = useMessagingStore((s) => s.typingByConv[conversationId] ?? EMPTY_TYPING);
  const loadMessages = useMessagingStore((s) => s.loadMessages);
  const setActiveConversation = useMessagingStore((s) => s.setActiveConversation);
  const sendMessage = useMessagingStore((s) => s.sendMessage);
  const sendAttachment = useMessagingStore((s) => s.sendAttachment);
  const retryMessage = useMessagingStore((s) => s.retryMessage);
  const emitTyping = useMessagingStore((s) => s.emitTyping);
  const markRead = useMessagingStore((s) => s.markRead);
  const reactToMessage = useMessagingStore((s) => s.reactToMessage);
  const editMessage = useMessagingStore((s) => s.editMessage);
  const deleteMessage = useMessagingStore((s) => s.deleteMessage);
  const togglePin = useMessagingStore((s) => s.togglePin);
  const toggleStar = useMessagingStore((s) => s.toggleStar);

  const [text, setText] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [selectedMsg, setSelectedMsg] = useState<ChatMessage | null>(null);

  const listRef = useRef<FlatList<ChatMessage>>(null);
  const typingTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    navigation?.setOptions({ title });
    setActiveConversation(conversationId);
    void loadMessages(conversationId);
    return () => {
      setActiveConversation(null);
      if (typingTimeout.current) clearTimeout(typingTimeout.current);
    };
  }, [conversationId, title, navigation, loadMessages, setActiveConversation]);

  useEffect(() => {
    const latestSeq = messages.reduce((acc, m) => Math.max(acc, m.seq || 0), 0);
    if (latestSeq > 0) {
      void markRead(conversationId, latestSeq);
    }
  }, [conversationId, messages, markRead]);

  const handleTextChange = (val: string) => {
    setText(val);
    emitTyping(conversationId, true);
    if (typingTimeout.current) clearTimeout(typingTimeout.current);
    typingTimeout.current = setTimeout(() => {
      emitTyping(conversationId, false);
    }, 2000);
  };

  const handleSend = async () => {
    if (!me?.id || !text.trim()) return;
    emitTyping(conversationId, false);

    if (editingMsg) {
      const nextBody = text.trim();
      setEditingMsg(null);
      setText('');
      await editMessage(editingMsg.id, nextBody);
      return;
    }

    const replySnapshot = replyTo;
    const payload = text;
    setText('');
    setReplyTo(null);
    await sendMessage(conversationId, me.id, payload, replySnapshot);
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 80);
  };

  const pickImage = async (fromCamera: boolean) => {
    setShowAttachMenu(false);
    if (!me?.id) return;
    if (fromCamera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (perm.status !== 'granted') return;
    }
    const res = fromCamera
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });

    if (res.canceled || !res.assets[0]) return;
    const asset = res.assets[0];
    await sendAttachment(conversationId, me.id, {
      kind: 'IMAGE',
      uri: asset.uri,
      fileName: asset.fileName || `photo_${Date.now()}.jpg`,
      mimeType: asset.mimeType || 'image/jpeg',
      sizeBytes: asset.fileSize,
    });
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
  };

  const pickDocument = async () => {
    setShowAttachMenu(false);
    if (!me?.id) return;
    const res = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'text/plain', 'text/csv', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'image/*'],
      copyToCacheDirectory: true,
    });
    if (res.canceled || !res.assets[0]) return;
    const doc = res.assets[0];
    await sendAttachment(conversationId, me.id, {
      kind: 'DOCUMENT',
      uri: doc.uri,
      fileName: doc.name || `document_${Date.now()}`,
      mimeType: doc.mimeType || 'application/pdf',
      sizeBytes: doc.size,
    });
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
  };

  const renderStatusIcon = (item: ChatMessage) => {
    if (item.senderId !== me?.id) return null;
    if (item.status === 'SENDING') {
      return <Ionicons name="time-outline" size={13} color="rgba(255,255,255,0.75)" />;
    }
    if (item.status === 'FAILED') {
      return <Ionicons name="alert-circle" size={14} color="#FFD2D2" />;
    }
    if (item.status === 'SENT') {
      return <Ionicons name="checkmark" size={14} color="rgba(255,255,255,0.85)" />;
    }
    return (
      <Ionicons
        name="checkmark-done"
        size={14}
        color={item.status === 'READ' ? '#9BE7FF' : 'rgba(255,255,255,0.85)'}
      />
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={88}
    >
      {/* Live Presence Strip */}
      <View style={styles.subHeader}>
        {typingUsers.length > 0 ? (
          <View style={[styles.presencePill, styles.presenceTyping]}>
            <View style={[styles.presenceDot, { backgroundColor: COLORS.primary }]} />
            <Text style={[styles.presenceText, { color: COLORS.primary }]}>
              Typing a message...
            </Text>
          </View>
        ) : !connected ? (
          <View style={[styles.presencePill, styles.presenceOfflineNet]}>
            <Ionicons name="cloud-offline-outline" size={13} color={COLORS.error} />
            <Text style={[styles.presenceText, { color: COLORS.error }]}>
              Reconnecting · Messages queued
            </Text>
          </View>
        ) : isPeerOnline ? (
          <View style={[styles.presencePill, styles.presenceActive]}>
            <View style={styles.presenceHalo}>
              <View style={[styles.presenceDot, { backgroundColor: COLORS.success }]} />
            </View>
            <Text style={[styles.presenceText, { color: COLORS.success }]}>
              Active now
            </Text>
          </View>
        ) : (
          <View style={[styles.presencePill, styles.presenceInactive]}>
            <View style={styles.presenceDotInactive} />
            <Text style={[styles.presenceText, { color: COLORS.textSecondary }]}>
              {formatLastSeen(resolvedLastSeen)}
            </Text>
          </View>
        )}
      </View>

      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(item) => item.clientMessageId || item.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={loadingMessages ? <ChatThreadSkeleton /> : undefined}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
        renderItem={({ item }) => {
          const isMine = item.senderId === me?.id;
          const isDeleted = Boolean(item.deletedForEveryoneAt);
          const isStarred = (item.bookmarks?.length ?? 0) > 0;

          return (
            <TouchableOpacity
              onLongPress={() => !isDeleted && setSelectedMsg(item)}
              onPress={() => {
                if (item.status === 'FAILED') {
                  void retryMessage(conversationId, item.clientMessageId);
                }
              }}
              activeOpacity={0.9}
              style={[styles.msgRow, isMine ? styles.msgRowMine : styles.msgRowTheirs]}
            >
              <View style={[styles.bubble, isMine ? styles.bubbleMine : styles.bubbleTheirs]}>
                {item.replyTo ? (
                  <View style={[styles.replyQuote, isMine && styles.replyQuoteMine]}>
                    <Text
                      style={[styles.replyQuoteText, isMine && { color: '#EAF4EF' }]}
                      numberOfLines={1}
                    >
                      {item.replyTo.deletedForEveryoneAt
                        ? 'Deleted message'
                        : item.replyTo.body || `[${item.replyTo.type}]`}
                    </Text>
                  </View>
                ) : null}

                {!isDeleted && item.attachments && item.attachments.length > 0 ? (
                  <View style={{ gap: 6, marginBottom: item.body ? 6 : 2 }}>
                    {item.attachments.map((att, idx) => {
                      const resolved = resolveMediaUrl(att.url) || att.url;
                      if (att.kind === 'IMAGE') {
                        return (
                          <TouchableOpacity
                            key={`${att.storageKey}-${idx}`}
                            onPress={() => {
                              if (item.status === 'FAILED') {
                                void retryMessage(conversationId, item.clientMessageId);
                              } else {
                                setPreviewImageUrl(resolved);
                              }
                            }}
                            activeOpacity={0.9}
                          >
                            <Image
                              source={{ uri: resolved }}
                              style={styles.chatImage}
                              resizeMode="cover"
                            />
                          </TouchableOpacity>
                        );
                      }
                      return (
                        <TouchableOpacity
                          key={`${att.storageKey}-${idx}`}
                          onPress={() => {
                            if (item.status === 'FAILED') {
                              void retryMessage(conversationId, item.clientMessageId);
                            } else {
                              void Linking.openURL(resolved);
                            }
                          }}
                          style={[styles.docCard, isMine && styles.docCardMine]}
                        >
                          <Ionicons
                            name="document-text-outline"
                            size={20}
                            color={isMine ? COLORS.surface : COLORS.primary}
                          />
                          <View style={{ flex: 1 }}>
                            <Text
                              style={[styles.docName, isMine && { color: COLORS.surface }]}
                              numberOfLines={1}
                            >
                              {att.fileName}
                            </Text>
                            <Text
                              style={[
                                styles.docSize,
                                isMine && { color: 'rgba(255,255,255,0.75)' },
                              ]}
                            >
                              {Math.max(1, Math.round((att.sizeBytes || 1024) / 1024))} KB
                            </Text>
                          </View>
                          <Ionicons
                            name="download-outline"
                            size={16}
                            color={isMine ? COLORS.surface : COLORS.textSecondary}
                          />
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ) : null}

                {isDeleted || item.body ? (
                  <Text
                    style={[
                      styles.msgText,
                      isMine && { color: COLORS.surface },
                      isDeleted && styles.deletedText,
                    ]}
                  >
                    {isDeleted ? 'This message was deleted' : item.body}
                  </Text>
                ) : null}

                <View style={styles.metaRow}>
                  {item.isPinned ? (
                    <Ionicons
                      name="pin"
                      size={11}
                      color={isMine ? 'rgba(255,255,255,0.8)' : COLORS.textSecondary}
                    />
                  ) : null}
                  {isStarred ? (
                    <Ionicons
                      name="star"
                      size={11}
                      color={isMine ? '#FFE082' : COLORS.accent}
                    />
                  ) : null}
                  {item.editedAt ? (
                    <Text style={[styles.timeText, isMine && { color: 'rgba(255,255,255,0.75)' }]}>
                      edited
                    </Text>
                  ) : null}
                  <Text style={[styles.timeText, isMine && { color: 'rgba(255,255,255,0.8)' }]}>
                    {new Date(item.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </Text>
                  {renderStatusIcon(item)}
                </View>

                {item.status === 'FAILED' ? (
                  <Text style={styles.retryHint}>Tap to retry</Text>
                ) : null}
              </View>

              {item.reactions && item.reactions.length > 0 ? (
                <View style={[styles.reactionStrip, isMine ? { right: 8 } : { left: 8 }]}>
                  {item.reactions.map((r, idx) => (
                    <Text key={`${r.userId}-${idx}`} style={styles.reactionEmoji}>
                      {r.emoji}
                    </Text>
                  ))}
                </View>
              ) : null}
            </TouchableOpacity>
          );
        }}
      />

      {/* Reply / Edit Banner */}
      {(replyTo || editingMsg) ? (
        <View style={styles.contextBanner}>
          <View style={{ flex: 1 }}>
            <Text style={styles.contextLabel}>
              {editingMsg ? 'Editing message' : 'Replying to'}
            </Text>
            <Text style={styles.contextPreview} numberOfLines={1}>
              {(editingMsg || replyTo)?.body || ''}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              setReplyTo(null);
              setEditingMsg(null);
              if (editingMsg) setText('');
            }}
          >
            <Ionicons name="close" size={20} color={COLORS.textSecondary} />
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Quick Emoji Tray */}
      {showEmojiPicker ? (
        <View style={styles.emojiTray}>
          {COMPOSER_EMOJIS.map((emoji) => (
            <TouchableOpacity
              key={emoji}
              onPress={() => handleTextChange(`${text}${emoji}`)}
              style={styles.trayEmojiBtn}
            >
              <Text style={{ fontSize: 22 }}>{emoji}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}

      {/* Composer */}
      <View style={styles.composer}>
        <TouchableOpacity
          onPress={() => {
            setShowEmojiPicker(false);
            setShowAttachMenu(true);
          }}
          style={styles.emojiToggleBtn}
          accessibilityLabel="Attach picture or file"
        >
          <Ionicons name="add-circle-outline" size={24} color={COLORS.primary} />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setShowEmojiPicker((v) => !v)}
          style={styles.emojiToggleBtn}
          accessibilityLabel="Toggle emoji picker"
        >
          <Ionicons
            name={showEmojiPicker ? 'keypad-outline' : 'happy-outline'}
            size={22}
            color={showEmojiPicker ? COLORS.primary : COLORS.textSecondary}
          />
        </TouchableOpacity>
        <TextInput
          value={text}
          onChangeText={handleTextChange}
          placeholder="Message..."
          placeholderTextColor={COLORS.textSecondary}
          multiline
          style={styles.input}
        />
        <TouchableOpacity
          onPress={handleSend}
          disabled={!text.trim()}
          style={[styles.sendBtn, !text.trim() && { opacity: 0.45 }]}
        >
          <Ionicons name={editingMsg ? 'checkmark' : 'send'} size={18} color={COLORS.surface} />
        </TouchableOpacity>
      </View>

      {/* Attachment Sheet */}
      <Modal
        visible={showAttachMenu}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAttachMenu(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setShowAttachMenu(false)}>
          <Pressable style={styles.sheet} onPress={() => undefined}>
            <Text style={styles.sheetHeading}>Share in chat</Text>
            <TouchableOpacity style={styles.sheetItem} onPress={() => pickImage(false)}>
              <Ionicons name="image-outline" size={20} color={COLORS.primary} />
              <Text style={styles.sheetText}>Photo Library</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.sheetItem} onPress={() => pickImage(true)}>
              <Ionicons name="camera-outline" size={20} color={COLORS.primary} />
              <Text style={styles.sheetText}>Take Photo</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.sheetItem} onPress={pickDocument}>
              <Ionicons name="document-attach-outline" size={20} color={COLORS.primary} />
              <Text style={styles.sheetText}>Document / PDF</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Fullscreen Image Preview */}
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

      {/* Message Action Sheet */}
      <Modal
        visible={selectedMsg !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedMsg(null)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setSelectedMsg(null)}>
          <Pressable style={styles.sheet} onPress={() => undefined}>
            <View style={styles.emojiRow}>
              {QUICK_REACTIONS.map((emoji) => (
                <TouchableOpacity
                  key={emoji}
                  onPress={() => {
                    if (selectedMsg) void reactToMessage(selectedMsg.id, emoji);
                    setSelectedMsg(null);
                  }}
                  style={styles.emojiBtn}
                >
                  <Text style={{ fontSize: 22 }}>{emoji}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity
              style={styles.sheetItem}
              onPress={() => {
                setReplyTo(selectedMsg);
                setSelectedMsg(null);
              }}
            >
              <Ionicons name="arrow-undo-outline" size={18} color={COLORS.dark} />
              <Text style={styles.sheetText}>Reply</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.sheetItem}
              onPress={() => {
                if (selectedMsg) void togglePin(selectedMsg.id);
                setSelectedMsg(null);
              }}
            >
              <Ionicons name="pin-outline" size={18} color={COLORS.dark} />
              <Text style={styles.sheetText}>
                {selectedMsg?.isPinned ? 'Unpin' : 'Pin message'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.sheetItem}
              onPress={() => {
                if (selectedMsg) void toggleStar(conversationId, selectedMsg.id);
                setSelectedMsg(null);
              }}
            >
              <Ionicons name="star-outline" size={18} color={COLORS.dark} />
              <Text style={styles.sheetText}>Star / Unstar</Text>
            </TouchableOpacity>

            {selectedMsg?.senderId === me?.id ? (
              <TouchableOpacity
                style={styles.sheetItem}
                onPress={() => {
                  setEditingMsg(selectedMsg);
                  setText(selectedMsg?.body || '');
                  setSelectedMsg(null);
                }}
              >
                <Ionicons name="create-outline" size={18} color={COLORS.dark} />
                <Text style={styles.sheetText}>Edit</Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              style={styles.sheetItem}
              onPress={() => {
                if (selectedMsg) void deleteMessage(conversationId, selectedMsg.id, 'me');
                setSelectedMsg(null);
              }}
            >
              <Ionicons name="trash-outline" size={18} color={COLORS.error} />
              <Text style={[styles.sheetText, { color: COLORS.error }]}>Delete for me</Text>
            </TouchableOpacity>

            {selectedMsg?.senderId === me?.id ? (
              <TouchableOpacity
                style={styles.sheetItem}
                onPress={() => {
                  if (selectedMsg) void deleteMessage(conversationId, selectedMsg.id, 'everyone');
                  setSelectedMsg(null);
                }}
              >
                <Ionicons name="trash" size={18} color={COLORS.error} />
                <Text style={[styles.sheetText, { color: COLORS.error }]}>Delete for everyone</Text>
              </TouchableOpacity>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  subHeader: {
    paddingVertical: 8,
    paddingHorizontal: SPACING.md,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
  },
  presencePill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 10,
    height: 26,
    borderRadius: RADIUS.pill,
  },
  presenceActive: {
    backgroundColor: COLORS.successSoft,
  },
  presenceInactive: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  presenceTyping: {
    backgroundColor: COLORS.primarySoft,
  },
  presenceOfflineNet: {
    backgroundColor: COLORS.errorSoft,
  },
  presenceHalo: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: 'rgba(33, 134, 90, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  presenceDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  presenceDotInactive: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: COLORS.textSecondary,
    backgroundColor: 'transparent',
  },
  presenceText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  list: { paddingHorizontal: SPACING.md, paddingVertical: 12, paddingBottom: 20 },
  msgRow: { marginBottom: 12, position: 'relative' },
  msgRowMine: { alignItems: 'flex-end' },
  msgRowTheirs: { alignItems: 'flex-start' },
  bubble: {
    maxWidth: '80%',
    borderRadius: RADIUS.lg,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  bubbleMine: {
    backgroundColor: COLORS.primary,
    borderBottomRightRadius: 4,
  },
  bubbleTheirs: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderBottomLeftRadius: 4,
  },
  replyQuote: {
    borderLeftWidth: 3,
    borderLeftColor: COLORS.primary,
    paddingLeft: 8,
    marginBottom: 6,
    opacity: 0.9,
  },
  replyQuoteMine: { borderLeftColor: '#B8E5CF' },
  replyQuoteText: { fontFamily: FONTS.sansRegular, fontSize: 12, color: COLORS.textSecondary },
  msgText: { fontFamily: FONTS.sansRegular, fontSize: 15, lineHeight: 20, color: COLORS.dark },
  deletedText: { fontStyle: 'italic', opacity: 0.75 },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    marginTop: 4,
  },
  timeText: { fontFamily: FONTS.sansRegular, fontSize: 10.5, color: COLORS.textSecondary },
  retryHint: { fontFamily: FONTS.sansSemiBold, fontSize: 11, color: '#FFD2D2', marginTop: 3 },
  reactionStrip: {
    position: 'absolute',
    bottom: -10,
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  reactionEmoji: { fontSize: 12 },
  contextBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    gap: 10,
  },
  contextLabel: { fontFamily: FONTS.sansBold, fontSize: 11, color: COLORS.primary },
  contextPreview: { fontFamily: FONTS.sansRegular, fontSize: 13, color: COLORS.textSecondary },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  input: {
    flex: 1,
    minHeight: 42,
    maxHeight: 110,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontFamily: FONTS.sansRegular,
    fontSize: 15,
    color: COLORS.dark,
  },
  emojiToggleBtn: {
    width: 38,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiTray: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-around',
    paddingHorizontal: SPACING.sm,
    paddingVertical: 10,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 6,
  },
  trayEmojiBtn: {
    padding: 6,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(16,16,16,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.lg,
    borderTopRightRadius: RADIUS.lg,
    padding: SPACING.md,
    paddingBottom: 28,
  },
  emojiRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingBottom: 12,
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  emojiBtn: { padding: 6 },
  sheetItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  sheetText: { fontFamily: FONTS.sansSemiBold, fontSize: 15, color: COLORS.dark },
  sheetHeading: {
    fontFamily: FONTS.sansBold,
    fontSize: 13,
    color: COLORS.textSecondary,
    marginBottom: 8,
  },
  chatImage: {
    width: 210,
    height: 170,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.border,
  },
  docCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    minWidth: 190,
  },
  docCardMine: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderColor: 'rgba(255,255,255,0.28)',
  },
  docName: { fontFamily: FONTS.sansSemiBold, fontSize: 13, color: COLORS.dark },
  docSize: { fontFamily: FONTS.sansRegular, fontSize: 11, color: COLORS.textSecondary },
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
