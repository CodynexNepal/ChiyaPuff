import React, { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Avatar, EmptyState } from '../components/UI';
import { PresenceBadge } from '../components/PresenceBadge';
import { ChatListSkeleton } from '../components/Skeleton';
import { useAuthStore } from '../store/authStore';
import { ConversationSummary, useMessagingStore } from '../store/messagingStore';
import { COLORS, FONTS, RADIUS, SPACING, TYPOGRAPHY } from '../theme/tokens';

function formatTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function ChatsListScreen({
  navigation,
}: {
  navigation: { navigate: (s: string, p?: Record<string, unknown>) => void; goBack: () => void };
}) {
  const insets = useSafeAreaInsets();
  const me = useAuthStore((s) => s.user);
  const conversations = useMessagingStore((s) => s.conversations);
  const loading = useMessagingStore((s) => s.loadingConversations);
  const fetchConversations = useMessagingStore((s) => s.fetchConversations);
  const archiveConversation = useMessagingStore((s) => s.archiveConversation);

  const [showArchived, setShowArchived] = useState(false);
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void fetchConversations(showArchived);
    }, [fetchConversations, showArchived]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchConversations(showArchived);
    setRefreshing(false);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => {
      const name = (c.group?.name || c.peer?.profile?.fullName || '').toLowerCase();
      const body = (c.lastMessage?.body || '').toLowerCase();
      return name.includes(q) || body.includes(q);
    });
  }, [conversations, search]);

  const openChat = (item: ConversationSummary) => {
    const title = item.group?.name || item.peer?.profile?.fullName || 'Chat';
    navigation.navigate('ChatThread', {
      conversationId: item.conversationId,
      title,
      peerId: item.peer?.id,
      peerOnline: item.peerPresence?.status === 'ONLINE',
      peerLastSeenAt: item.peerPresence?.lastSeenAt,
    });
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) }]}>
        <View style={styles.topRow}>
          <View style={styles.titleRow}>
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              style={styles.backBtn}
              accessibilityLabel="Back"
            >
              <Ionicons name="arrow-back" size={20} color={COLORS.dark} />
            </TouchableOpacity>
            <Text style={styles.title}>Chats</Text>
          </View>
        </View>

        <View style={styles.searchBox}>
          <Ionicons name="search" size={17} color={COLORS.textSecondary} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search conversations..."
            placeholderTextColor={COLORS.textSecondary}
            style={styles.searchInput}
          />
          {search ? (
            <TouchableOpacity onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={17} color={COLORS.textSecondary} />
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.filterRow}>
          <TouchableOpacity
            onPress={() => setShowArchived(false)}
            style={[styles.filterChip, !showArchived && styles.filterChipActive]}
          >
            <Text style={[styles.filterText, !showArchived && styles.filterTextActive]}>
              Inbox
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setShowArchived(true)}
            style={[styles.filterChip, showArchived && styles.filterChipActive]}
          >
            <Text style={[styles.filterText, showArchived && styles.filterTextActive]}>
              Archived
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.conversationId}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />
        }
        ListEmptyComponent={
          loading ? (
            <ChatListSkeleton count={6} />
          ) : (
            <EmptyState
              icon="chatbubbles-outline"
              title={showArchived ? 'No archived chats' : 'No conversations yet'}
              subtitle="Open any founder profile in Discover and tap Message to start a real-time chat."
            />
          )
        }
        renderItem={({ item }) => {
          const displayName = item.group?.name || item.peer?.profile?.fullName || 'Member';
          const isOnline = item.peerPresence?.status === 'ONLINE';
          const preview = item.lastMessage?.deletedForEveryoneAt
            ? 'Message deleted'
            : item.lastMessage?.body || (item.lastMessage ? `[${item.lastMessage.type}]` : 'Say hello over chiya...');
          const isMine = item.lastMessage?.senderId === me?.id;

          return (
            <TouchableOpacity
              onPress={() => openChat(item)}
              onLongPress={() => archiveConversation(item.conversationId, !showArchived)}
              activeOpacity={0.82}
              style={styles.chatRow}
            >
              <View style={styles.avatarWrap}>
                <Avatar name={displayName} size={48} />
                <View
                  style={[
                    styles.presenceBadge,
                    isOnline ? styles.presenceBadgeOnline : styles.presenceBadgeOffline,
                  ]}
                />
              </View>

              <View style={styles.chatBody}>
                <View style={styles.rowTop}>
                  <View style={styles.nameBadgeRow}>
                    <Text style={styles.peerName} numberOfLines={1}>
                      {displayName}
                    </Text>
                    {item.type === 'DIRECT' ? <PresenceBadge isOnline={isOnline} /> : null}
                  </View>
                  <Text style={styles.timeText}>
                    {formatTime(item.lastMessage?.createdAt || item.lastMessageAt)}
                  </Text>
                </View>

                <View style={styles.rowBottom}>
                  <View style={styles.previewWrap}>
                    {isMine && item.lastMessage ? (
                      <Ionicons
                        name={
                          item.lastMessage.status === 'SENT'
                            ? 'checkmark'
                            : 'checkmark-done'
                        }
                        size={14}
                        color={
                          item.lastMessage.status === 'READ'
                            ? COLORS.primary
                            : COLORS.textSecondary
                        }
                        style={{ marginRight: 4 }}
                      />
                    ) : null}
                    <Text style={styles.previewText} numberOfLines={1}>
                      {preview}
                    </Text>
                  </View>

                  <View style={styles.badges}>
                    {item.mutedUntil ? (
                      <Ionicons
                        name="volume-mute-outline"
                        size={14}
                        color={COLORS.textSecondary}
                      />
                    ) : null}
                    {item.unreadCount > 0 ? (
                      <View style={styles.unreadPill}>
                        <Text style={styles.unreadText}>
                          {item.unreadCount > 99 ? '99+' : item.unreadCount}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </View>
            </TouchableOpacity>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: FONTS.displaySemiBold,
    fontSize: 26,
    color: COLORS.dark,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.md,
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
  filterRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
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
  filterText: { fontFamily: FONTS.sansSemiBold, fontSize: 12.5, color: COLORS.dark },
  filterTextActive: { color: COLORS.surface },
  list: { paddingHorizontal: SPACING.md, paddingBottom: 40 },
  chatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 12,
  },
  avatarWrap: { position: 'relative' },
  presenceBadge: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2.5,
    borderColor: COLORS.background,
  },
  presenceBadgeOnline: {
    backgroundColor: COLORS.success,
  },
  presenceBadgeOffline: {
    backgroundColor: '#C5C2B8',
  },
  chatBody: { flex: 1 },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  peerName: { ...TYPOGRAPHY.h3, color: COLORS.dark, flexShrink: 1 },
  nameBadgeRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginRight: 8,
  },
  statusTag: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  statusTagActive: { backgroundColor: COLORS.successSoft },
  statusTagInactive: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  statusTagText: { fontFamily: FONTS.sansBold, fontSize: 10 },
  timeText: { fontFamily: FONTS.sansRegular, fontSize: 12, color: COLORS.textSecondary },
  rowBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  previewWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', marginRight: 8 },
  previewText: { fontFamily: FONTS.sansRegular, fontSize: 13.5, color: COLORS.textSecondary, flex: 1 },
  badges: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  unreadPill: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadText: {
    fontFamily: FONTS.sansBold,
    fontSize: 11,
    lineHeight: 13,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: COLORS.surface,
  },
});
