import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { io, Socket } from 'socket.io-client';
import { create } from 'zustand';
import { ACCESS_TOKEN_KEY, API_URL, api, uploadMultipart } from '../services/api';
import { presentLocalNotification } from '../services/notifications';
import { useRealtimeStore } from './realtimeStore';

const API_ORIGIN = API_URL.replace(/\/api\/v1\/?$/, '');

export type MessageStatus = 'SENDING' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';

export interface ChatAttachment {
  id?: string;
  kind: 'IMAGE' | 'VIDEO' | 'AUDIO' | 'VOICE' | 'DOCUMENT';
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  storageKey: string;
  url: string;
  durationMs?: number | null;
}

export interface ChatMessage {
  id: string;
  clientMessageId: string;
  conversationId: string;
  senderId: string;
  seq: number;
  type: string;
  body: string | null;
  status: MessageStatus;
  isPinned?: boolean;
  editedAt?: string | null;
  deletedForEveryoneAt?: string | null;
  createdAt: string;
  attachments?: ChatAttachment[];
  replyTo?: {
    id: string;
    senderId: string;
    type: string;
    body: string | null;
    deletedForEveryoneAt?: string | null;
  } | null;
  reactions?: Array<{ userId: string; emoji: string }>;
  bookmarks?: Array<{ id: string }>;
}

export interface ConversationSummary {
  conversationId: string;
  type: 'DIRECT' | 'GROUP';
  lastSeq: number;
  lastMessageAt: string | null;
  unreadCount: number;
  archivedAt: string | null;
  mutedUntil: string | null;
  peer?: {
    id: string;
    isVerifiedProfile: boolean;
    profile?: {
      fullName: string;
      avatarUrl: string | null;
      profession: string | null;
    } | null;
  } | null;
  peerPresence?: {
    status: 'ONLINE' | 'AWAY' | 'OFFLINE';
    lastSeenAt: string;
  } | null;
  group?: {
    id: string;
    name: string;
    avatarUrl?: string | null;
  } | null;
  lastMessage?: {
    id: string;
    seq: number;
    type: string;
    body: string | null;
    senderId: string;
    status: MessageStatus;
    deletedForEveryoneAt?: string | null;
    createdAt: string;
  } | null;
}

interface PendingOutbound {
  conversationId: string;
  clientMessageId: string;
  body: string;
  replyToId?: string;
  attempts: number;
}

interface MessagingState {
  connected: boolean;
  socket: Socket | null;
  conversations: ConversationSummary[];
  loadingConversations: boolean;
  loadingMessagesByConv: Record<string, boolean>;
  messagesByConv: Record<string, ChatMessage[]>;
  pendingQueue: PendingOutbound[];
  typingByConv: Record<string, string[]>;
  activeConversationId: string | null;

  connect: (myUserId: string) => Promise<void>;
  disconnect: () => void;
  fetchConversations: (archived?: boolean) => Promise<void>;
  openDirectChat: (recipientId: string) => Promise<string>;
  loadMessages: (conversationId: string) => Promise<void>;
  syncConversation: (conversationId: string) => Promise<void>;
  setActiveConversation: (conversationId: string | null) => void;
  sendMessage: (
    conversationId: string,
    myUserId: string,
    body: string,
    replyTo?: ChatMessage | null,
  ) => Promise<void>;
  sendAttachment: (
    conversationId: string,
    myUserId: string,
    file: {
      kind: 'IMAGE' | 'DOCUMENT';
      uri: string;
      fileName: string;
      mimeType: string;
      sizeBytes?: number;
    },
  ) => Promise<void>;
  retryMessage: (conversationId: string, clientMessageId: string) => Promise<void>;
  flushPendingQueue: () => Promise<void>;
  emitTyping: (conversationId: string, isTyping: boolean) => void;
  markRead: (conversationId: string, upToSeq: number) => Promise<void>;
  reactToMessage: (messageId: string, emoji: string) => Promise<void>;
  editMessage: (messageId: string, body: string) => Promise<void>;
  deleteMessage: (
    conversationId: string,
    messageId: string,
    scope: 'me' | 'everyone',
  ) => Promise<void>;
  togglePin: (messageId: string) => Promise<void>;
  toggleStar: (conversationId: string, messageId: string) => Promise<void>;
  archiveConversation: (conversationId: string, archived: boolean) => Promise<void>;
  muteConversation: (conversationId: string, mutedUntil: string | null) => Promise<void>;
}

function generateUuidV4(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
let syncPollTimer: ReturnType<typeof setInterval> | null = null;

export const useMessagingStore = create<MessagingState>((set, get) => ({
  connected: false,
  socket: null,
  conversations: [],
  loadingConversations: false,
  loadingMessagesByConv: {},
  messagesByConv: {},
  pendingQueue: [],
  typingByConv: {},
  activeConversationId: null,

  connect: async (myUserId: string) => {
    const existing = get().socket;
    if (existing?.connected) return;
    if (existing) {
      existing.disconnect();
    }

    const token = await SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
    if (!token) return;

    // Register current mobile device session
    const deviceIdentifier = `chiya-${Platform.OS}-${myUserId.slice(0, 8)}`;
    void api
      .post('/messaging/devices/register', {
        deviceIdentifier,
        name: `${Platform.OS === 'ios' ? 'iPhone' : 'Android'} App`,
        platform: Platform.OS === 'ios' ? 'IOS' : 'ANDROID',
        appVersion: '1.0.0',
      })
      .catch(() => undefined);

    const socket = io(`${API_ORIGIN}/messaging`, {
      auth: { token, deviceId: deviceIdentifier },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
    });

    socket.on('connect', () => {
      set({ connected: true });
      void get().flushPendingQueue();
      const activeId = get().activeConversationId;
      if (activeId) {
        socket.emit('conversation:join', { conversationId: activeId });
        void get().syncConversation(activeId);
      }
      void get().fetchConversations();
    });

    socket.on('disconnect', () => {
      // Keep connected true if REST fallback is active against serverless hosts
      if (!syncPollTimer) {
        set({ connected: false });
      }
    });

    socket.on('connect_error', () => {
      // Do not flash Reconnecting if REST API is reachable
    });

    socket.on(
      'message:ack',
      (ack: {
        clientMessageId: string;
        messageId: string;
        conversationId: string;
        seq: number;
        status: MessageStatus;
        createdAt: string;
      }) => {
        set((state) => {
          const list = state.messagesByConv[ack.conversationId] || [];
          const next = list.map((m) =>
            m.clientMessageId === ack.clientMessageId
              ? {
                  ...m,
                  id: ack.messageId,
                  seq: ack.seq,
                  status: ack.status,
                  createdAt: ack.createdAt,
                }
              : m,
          );
          return {
            messagesByConv: { ...state.messagesByConv, [ack.conversationId]: next },
          };
        });
      },
    );

    socket.on('message:new', (msg: ChatMessage) => {
      set((state) => {
        const list = state.messagesByConv[msg.conversationId] || [];
        const exists = list.some(
          (m) => m.id === msg.id || m.clientMessageId === msg.clientMessageId,
        );
        const updatedList = exists
          ? list.map((m) =>
              m.id === msg.id || m.clientMessageId === msg.clientMessageId ? msg : m,
            )
          : [...list, msg];

        return {
          messagesByConv: {
            ...state.messagesByConv,
            [msg.conversationId]: updatedList.sort((a, b) => a.seq - b.seq),
          },
        };
      });

      if (msg.senderId !== myUserId) {
        void api
          .post(`/messaging/conversations/${msg.conversationId}/delivered`, {
            upToSeq: msg.seq,
          })
          .catch(() => undefined);

        if (get().activeConversationId === msg.conversationId) {
          void get().markRead(msg.conversationId, msg.seq);
        }
      }
      void get().fetchConversations();
    });

    socket.on(
      'message:notify',
      (evt: {
        conversationId: string;
        messageId: string;
        title: string;
        body: string;
        senderId: string;
      }) => {
        if (!evt?.conversationId || evt.senderId === myUserId) return;
        void get().fetchConversations();
        // Suppress banner & sound when the user is already inside this conversation
        if (get().activeConversationId === evt.conversationId) return;

        useRealtimeStore.getState().showToast(
          {
            title: evt.title,
            body: evt.body,
            conversationId: evt.conversationId,
          },
          true,
        );
        void presentLocalNotification(evt.title, evt.body, {
          type: 'CHAT_MESSAGE',
          conversationId: evt.conversationId,
        });
      },
    );

    socket.on(
      'message:receipt',
      (evt: {
        conversationId: string;
        userId: string;
        upToSeq: number;
        status: 'DELIVERED' | 'READ';
      }) => {
        if (evt.userId === myUserId) return;
        set((state) => {
          const list = state.messagesByConv[evt.conversationId] || [];
          const next = list.map((m) => {
            if (m.senderId === myUserId && m.seq > 0 && m.seq <= evt.upToSeq) {
              if (evt.status === 'READ' || m.status === 'SENT') {
                return { ...m, status: evt.status };
              }
            }
            return m;
          });
          return {
            messagesByConv: { ...state.messagesByConv, [evt.conversationId]: next },
          };
        });
      },
    );

    socket.on('message:updated', (msg: ChatMessage) => {
      set((state) => {
        const list = state.messagesByConv[msg.conversationId] || [];
        return {
          messagesByConv: {
            ...state.messagesByConv,
            [msg.conversationId]: list.map((m) => (m.id === msg.id ? msg : m)),
          },
        };
      });
    });

    socket.on(
      'message:deleted',
      (evt: { messageId: string; conversationId: string; scope: string }) => {
        set((state) => {
          const list = state.messagesByConv[evt.conversationId] || [];
          return {
            messagesByConv: {
              ...state.messagesByConv,
              [evt.conversationId]: list.map((m) =>
                m.id === evt.messageId
                  ? { ...m, body: null, deletedForEveryoneAt: new Date().toISOString() }
                  : m,
              ),
            },
          };
        });
      },
    );

    socket.on(
      'message:reaction',
      (evt: { messageId: string; userId: string; emoji: string | null }) => {
        set((state) => {
          const nextByConv: Record<string, ChatMessage[]> = {};
          for (const [cid, list] of Object.entries(state.messagesByConv)) {
            nextByConv[cid] = list.map((m) => {
              if (m.id !== evt.messageId) return m;
              const filtered = (m.reactions || []).filter((r) => r.userId !== evt.userId);
              if (evt.emoji) {
                filtered.push({ userId: evt.userId, emoji: evt.emoji });
              }
              return { ...m, reactions: filtered };
            });
          }
          return { messagesByConv: nextByConv };
        });
      },
    );

    socket.on(
      'typing:update',
      (evt: { conversationId: string; userId: string; isTyping: boolean }) => {
        if (evt.userId === myUserId) return;
        set((state) => {
          const current = state.typingByConv[evt.conversationId] || [];
          const next = evt.isTyping
            ? Array.from(new Set([...current, evt.userId]))
            : current.filter((id) => id !== evt.userId);
          return {
            typingByConv: { ...state.typingByConv, [evt.conversationId]: next },
          };
        });
      },
    );

    socket.on(
      'presence:update',
      (snap: { userId: string; status: 'ONLINE' | 'AWAY' | 'OFFLINE'; lastSeenAt: string }) => {
        set((state) => ({
          conversations: state.conversations.map((c) =>
            c.peer?.id === snap.userId
              ? { ...c, peerPresence: { status: snap.status, lastSeenAt: snap.lastSeenAt } }
              : c,
          ),
        }));
      },
    );

    if (heartbeatTimer) clearInterval(heartbeatTimer);
    heartbeatTimer = setInterval(() => {
      if (socket.connected) {
        socket.emit('presence:heartbeat', {
          activeConversationId: get().activeConversationId,
        });
      }
    }, 25000);

    // Automatic fast REST sync fallback (e.g. when backend runs on Vercel serverless)
    if (syncPollTimer) clearInterval(syncPollTimer);
    syncPollTimer = setInterval(() => {
      if (!socket.connected) {
        const activeId = get().activeConversationId;
        if (activeId) {
          void get().syncConversation(activeId);
        }
        void get().fetchConversations();
      }
    }, 3000);

    set({ socket, connected: true });
  },

  disconnect: () => {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
    if (syncPollTimer) {
      clearInterval(syncPollTimer);
      syncPollTimer = null;
    }
    get().socket?.disconnect();
    set({ socket: null, connected: false });
  },

  fetchConversations: async (archived = false) => {
    if (get().conversations.length === 0) {
      set({ loadingConversations: true });
    }
    try {
      const res = await api.get('/messaging/conversations', {
        params: archived ? { archived: 'true' } : undefined,
      });
      set({ conversations: res.data.data || [], connected: true });
    } catch {
      if (!get().socket?.connected) {
        set({ connected: false });
      }
    } finally {
      set({ loadingConversations: false });
    }
  },

  openDirectChat: async (recipientId: string) => {
    try {
      const res = await api.post('/messaging/conversations/direct', { recipientId });
      const convId = res.data.data.id as string;
      get().socket?.emit('conversation:join', { conversationId: convId });
      void get().fetchConversations();
      return convId;
    } catch {
      return '';
    }
  },

  loadMessages: async (conversationId: string) => {
    if (!conversationId) return;
    if ((get().messagesByConv[conversationId] || []).length === 0) {
      set((state) => ({
        loadingMessagesByConv: { ...state.loadingMessagesByConv, [conversationId]: true },
      }));
    }
    try {
      const res = await api.get(`/messaging/conversations/${conversationId}/messages`, {
        params: { limit: 40 },
      });
      const items = (res.data.data?.items || []) as ChatMessage[];
      set((state) => {
        const pending = (state.messagesByConv[conversationId] || []).filter(
          (m) => m.status === 'SENDING' || m.status === 'FAILED',
        );
        const merged = [...items];
        for (const p of pending) {
          if (!merged.some((m) => m.clientMessageId === p.clientMessageId)) {
            merged.push(p);
          }
        }
        return {
          messagesByConv: { ...state.messagesByConv, [conversationId]: merged },
        };
      });
    } catch {
      // Keep cached/pending messages on network/500 error
    } finally {
      set((state) => ({
        loadingMessagesByConv: { ...state.loadingMessagesByConv, [conversationId]: false },
      }));
    }
  },

  syncConversation: async (conversationId: string) => {
    const list = get().messagesByConv[conversationId] || [];
    const maxSeq = list.reduce((acc, m) => Math.max(acc, m.seq || 0), 0);
    try {
      const res = await api.get(`/messaging/conversations/${conversationId}/sync`, {
        params: { afterSeq: maxSeq },
      });
      const delta = (res.data.data || []) as ChatMessage[];
      if (delta.length === 0) return;
      set((state) => {
        const curr = state.messagesByConv[conversationId] || [];
        const map = new Map<string, ChatMessage>();
        for (const m of [...curr, ...delta]) {
          map.set(m.clientMessageId, m);
        }
        return {
          messagesByConv: {
            ...state.messagesByConv,
            [conversationId]: Array.from(map.values()).sort((a, b) => a.seq - b.seq),
          },
        };
      });
    } catch {
      // ignore offline sync error
    }
  },

  setActiveConversation: (conversationId: string | null) => {
    const prev = get().activeConversationId;
    if (prev && prev !== conversationId) {
      get().socket?.emit('conversation:leave', { conversationId: prev });
    }
    if (conversationId) {
      get().socket?.emit('conversation:join', { conversationId });
    }
    set({ activeConversationId: conversationId });
  },

  sendMessage: async (conversationId, myUserId, body, replyTo) => {
    const trimmed = body.trim();
    if (!trimmed) return;

    const clientMessageId = generateUuidV4();
    const optimistic: ChatMessage = {
      id: clientMessageId,
      clientMessageId,
      conversationId,
      senderId: myUserId,
      seq: Date.now(),
      type: 'TEXT',
      body: trimmed,
      status: 'SENDING',
      createdAt: new Date().toISOString(),
      replyTo: replyTo
        ? {
            id: replyTo.id,
            senderId: replyTo.senderId,
            type: replyTo.type,
            body: replyTo.body,
          }
        : null,
    };

    set((state) => ({
      messagesByConv: {
        ...state.messagesByConv,
        [conversationId]: [...(state.messagesByConv[conversationId] || []), optimistic],
      },
    }));

    try {
      const res = await api.post(`/messaging/conversations/${conversationId}/messages`, {
        clientMessageId,
        type: 'TEXT',
        body: trimmed,
        replyToId: replyTo?.id,
      });
      const saved = res.data.data as ChatMessage;
      set((state) => {
        const list = state.messagesByConv[conversationId] || [];
        return {
          messagesByConv: {
            ...state.messagesByConv,
            [conversationId]: list
              .map((m) => (m.clientMessageId === clientMessageId ? saved : m))
              .sort((a, b) => a.seq - b.seq),
          },
        };
      });
      void get().fetchConversations();
    } catch {
      set((state) => ({
        pendingQueue: [
          ...state.pendingQueue,
          { conversationId, clientMessageId, body: trimmed, replyToId: replyTo?.id, attempts: 1 },
        ],
        messagesByConv: {
          ...state.messagesByConv,
          [conversationId]: (state.messagesByConv[conversationId] || []).map((m) =>
            m.clientMessageId === clientMessageId ? { ...m, status: 'FAILED' } : m,
          ),
        },
      }));
    }
  },

  sendAttachment: async (conversationId, myUserId, file) => {
    const clientMessageId = generateUuidV4();
    const optimistic: ChatMessage = {
      id: clientMessageId,
      clientMessageId,
      conversationId,
      senderId: myUserId,
      seq: Date.now(),
      type: file.kind,
      body: file.kind === 'DOCUMENT' ? file.fileName : null,
      status: 'SENDING',
      createdAt: new Date().toISOString(),
      attachments: [
        {
          kind: file.kind,
          mimeType: file.mimeType,
          fileName: file.fileName,
          sizeBytes: file.sizeBytes || 1024,
          storageKey: file.fileName,
          url: file.uri,
        },
      ],
    };

    set((state) => ({
      messagesByConv: {
        ...state.messagesByConv,
        [conversationId]: [...(state.messagesByConv[conversationId] || []), optimistic],
      },
    }));

    try {
      const formData = new FormData();
      formData.append('file', {
        uri: file.uri,
        name: file.fileName,
        type: file.mimeType,
      } as unknown as Blob);

      const endpoint = file.kind === 'IMAGE' ? '/uploads/image' : '/uploads/file';
      const uploaded = await uploadMultipart(endpoint, formData);

      const msgRes = await api.post(`/messaging/conversations/${conversationId}/messages`, {
        clientMessageId,
        type: file.kind,
        body: file.kind === 'DOCUMENT' ? file.fileName : undefined,
        attachments: [
          {
            kind: file.kind,
            mimeType: uploaded.mimetype || file.mimeType,
            fileName: file.fileName,
            sizeBytes: uploaded.size || file.sizeBytes || 1024,
            storageKey: uploaded.filename,
            url: uploaded.url,
          },
        ],
      });
      const saved = msgRes.data.data as ChatMessage;
      set((state) => {
        const list = state.messagesByConv[conversationId] || [];
        return {
          messagesByConv: {
            ...state.messagesByConv,
            [conversationId]: list
              .map((m) => (m.clientMessageId === clientMessageId ? saved : m))
              .sort((a, b) => a.seq - b.seq),
          },
        };
      });
      void get().fetchConversations();
    } catch {
      set((state) => ({
        messagesByConv: {
          ...state.messagesByConv,
          [conversationId]: (state.messagesByConv[conversationId] || []).map((m) =>
            m.clientMessageId === clientMessageId ? { ...m, status: 'FAILED' } : m,
          ),
        },
      }));
    }
  },

  retryMessage: async (conversationId, clientMessageId) => {
    const msg = (get().messagesByConv[conversationId] || []).find(
      (m) => m.clientMessageId === clientMessageId,
    );
    const hasAttachment = Boolean(msg?.attachments && msg.attachments.length > 0);
    if (!msg || (!msg.body && !hasAttachment)) return;

    set((state) => ({
      messagesByConv: {
        ...state.messagesByConv,
        [conversationId]: (state.messagesByConv[conversationId] || []).map((m) =>
          m.clientMessageId === clientMessageId ? { ...m, status: 'SENDING' } : m,
        ),
      },
    }));

    try {
      let resolvedAttachments = msg.attachments;
      const firstAtt = msg.attachments?.[0];
      if (
        firstAtt &&
        !firstAtt.url.startsWith('/') &&
        !firstAtt.url.startsWith('http')
      ) {
        const formData = new FormData();
        formData.append('file', {
          uri: firstAtt.url,
          name: firstAtt.fileName,
          type: firstAtt.mimeType,
        } as unknown as Blob);
        const endpoint = firstAtt.kind === 'IMAGE' ? '/uploads/image' : '/uploads/file';
        const uploadRes = await api.post(endpoint, formData);
        const uploaded = uploadRes.data.data as {
          filename: string;
          mimetype: string;
          size: number;
          url: string;
        };
        resolvedAttachments = [
          {
            kind: firstAtt.kind,
            mimeType: uploaded.mimetype || firstAtt.mimeType,
            fileName: firstAtt.fileName,
            sizeBytes: uploaded.size || firstAtt.sizeBytes || 1024,
            storageKey: uploaded.filename,
            url: uploaded.url,
          },
        ];
      }

      const res = await api.post(`/messaging/conversations/${conversationId}/messages`, {
        clientMessageId,
        type: msg.type || 'TEXT',
        ...(msg.body ? { body: msg.body } : {}),
        replyToId: msg.replyTo?.id,
        ...(resolvedAttachments && resolvedAttachments.length > 0
          ? { attachments: resolvedAttachments }
          : {}),
      });
      const saved = res.data.data as ChatMessage;
      set((state) => ({
        pendingQueue: state.pendingQueue.filter((q) => q.clientMessageId !== clientMessageId),
        messagesByConv: {
          ...state.messagesByConv,
          [conversationId]: (state.messagesByConv[conversationId] || []).map((m) =>
            m.clientMessageId === clientMessageId ? saved : m,
          ),
        },
      }));
      void get().fetchConversations();
    } catch {
      set((state) => ({
        messagesByConv: {
          ...state.messagesByConv,
          [conversationId]: (state.messagesByConv[conversationId] || []).map((m) =>
            m.clientMessageId === clientMessageId ? { ...m, status: 'FAILED' } : m,
          ),
        },
      }));
    }
  },

  flushPendingQueue: async () => {
    const queue = [...get().pendingQueue];
    for (const item of queue) {
      await get().retryMessage(item.conversationId, item.clientMessageId);
    }
  },

  emitTyping: (conversationId, isTyping) => {
    get().socket?.emit(isTyping ? 'typing:start' : 'typing:stop', { conversationId });
  },

  markRead: async (conversationId, upToSeq) => {
    if (upToSeq <= 0) return;
    try {
      await api.post(`/messaging/conversations/${conversationId}/read`, { upToSeq });
      set((state) => ({
        conversations: state.conversations.map((c) =>
          c.conversationId === conversationId ? { ...c, unreadCount: 0 } : c,
        ),
      }));
    } catch {
      // ignore
    }
  },

  reactToMessage: async (messageId, emoji) => {
    try {
      await api.post(`/messaging/messages/${messageId}/reactions`, { emoji });
    } catch {
      // ignore
    }
  },

  editMessage: async (messageId, body) => {
    try {
      await api.patch(`/messaging/messages/${messageId}`, { body });
    } catch {
      // ignore
    }
  },

  deleteMessage: async (conversationId, messageId, scope) => {
    try {
      await api.delete(`/messaging/messages/${messageId}`, { params: { scope } });
      if (scope === 'me') {
        set((state) => ({
          messagesByConv: {
            ...state.messagesByConv,
            [conversationId]: (state.messagesByConv[conversationId] || []).filter(
              (m) => m.id !== messageId,
            ),
          },
        }));
      }
    } catch {
      // ignore
    }
  },

  togglePin: async (messageId) => {
    try {
      await api.post(`/messaging/messages/${messageId}/pin`);
    } catch {
      // ignore
    }
  },

  toggleStar: async (conversationId, messageId) => {
    try {
      const res = await api.post(`/messaging/messages/${messageId}/star`);
      const starred = Boolean(res.data.data?.starred);
      set((state) => ({
        messagesByConv: {
          ...state.messagesByConv,
          [conversationId]: (state.messagesByConv[conversationId] || []).map((m) =>
            m.id === messageId
              ? { ...m, bookmarks: starred ? [{ id: 'local' }] : [] }
              : m,
          ),
        },
      }));
    } catch {
      // ignore
    }
  },

  archiveConversation: async (conversationId, archived) => {
    try {
      await api.post(`/messaging/conversations/${conversationId}/archive`, { archived });
      await get().fetchConversations();
    } catch {
      // ignore
    }
  },

  muteConversation: async (conversationId, mutedUntil) => {
    try {
      await api.post(`/messaging/conversations/${conversationId}/mute`, { mutedUntil });
      await get().fetchConversations();
    } catch {
      // ignore
    }
  },
}));
