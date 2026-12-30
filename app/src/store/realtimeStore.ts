import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import { ACCESS_TOKEN_KEY, api, API_URL } from '../services/api';
import {
  playNotificationSound,
  presentLocalNotification,
} from '../services/notifications';

export type RealtimeTopic =
  | 'notifications'
  | 'proposals'
  | 'meetups'
  | 'problems'
  | 'stories'
  | 'feed'
  | 'discover';

export interface LiveToast {
  title: string;
  body: string;
  conversationId?: string;
}

interface RealtimeState {
  unreadCount: number;
  liveToast: LiveToast | null;
  versions: Record<RealtimeTopic, number>;
  refreshUnreadCount: (playOnIncrease?: boolean) => Promise<void>;
  showToast: (toast: LiveToast, playSound?: boolean) => void;
  clearToast: () => void;
  bumpTopic: (topic: RealtimeTopic) => void;
  start: () => void;
  stop: () => void;
}

let activeXhr: XMLHttpRequest | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;
let running = false;

export const useRealtimeStore = create<RealtimeState>((set, get) => ({
  unreadCount: 0,
  liveToast: null,
  versions: {
    notifications: 0,
    proposals: 0,
    meetups: 0,
    problems: 0,
    stories: 0,
    feed: 0,
    discover: 0,
  },

  clearToast: () => set({ liveToast: null }),

  showToast: (toast, playSound = true) => {
    if (playSound) {
      void playNotificationSound();
    }
    set({ liveToast: toast });
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => set({ liveToast: null }), 4500);
  },

  refreshUnreadCount: async (playOnIncrease = false) => {
    try {
      const prev = get().unreadCount;
      const res = await api.get('/notifications/unread-count');
      const count = res.data?.data?.unreadCount ?? 0;
      if (playOnIncrease && count > prev) {
        void playNotificationSound();
        try {
          const latestRes = await api.get('/notifications', { params: { limit: 1 } });
          const latest = latestRes.data?.data?.[0] as
            | { title?: string; body?: string }
            | undefined;
          if (latest?.title) {
            set({
              liveToast: {
                title: latest.title,
                body: latest.body || '',
              },
            });
            if (toastTimer) clearTimeout(toastTimer);
            toastTimer = setTimeout(() => set({ liveToast: null }), 4500);
            void presentLocalNotification(latest.title, latest.body || '');
          }
        } catch {
          // ignore
        }
        get().bumpTopic('notifications');
      }
      set({ unreadCount: count });
    } catch {
      // ignore transient network errors
    }
  },

  bumpTopic: (topic) => {
    set((state) => ({
      versions: {
        ...state.versions,
        [topic]: (state.versions[topic] ?? 0) + 1,
        ...(topic === 'stories' || topic === 'problems'
          ? { feed: (state.versions.feed ?? 0) + 1 }
          : {}),
      },
    }));
  },

  start: () => {
    if (running) return;
    running = true;

    void get().refreshUnreadCount(false);

    // Reliable 5s fallback sync for unread count
    pollTimer = setInterval(() => {
      if (!running) return;
      void get().refreshUnreadCount(true);
    }, 5000);

    const connectSse = async () => {
      if (!running) return;
      const token = await SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
      if (!token || !running) return;

      const xhr = new XMLHttpRequest();
      activeXhr = xhr;
      let lastIndex = 0;

      xhr.open('GET', `${API_URL}/events/stream?token=${encodeURIComponent(token)}`, true);
      xhr.setRequestHeader('Accept', 'text/event-stream');

      xhr.onprogress = () => {
        const text = xhr.responseText || '';
        const chunk = text.slice(lastIndex);
        lastIndex = text.length;
        const lines = chunk.split('\n');
        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          const raw = line.slice(5).trim();
          if (!raw) continue;
          try {
            const parsed = JSON.parse(raw) as {
              topic?: string;
              payload?: { title?: string; body?: string };
            };
            if (!parsed.topic || parsed.topic === 'ping') continue;
            if (parsed.topic === 'notifications') {
              if (parsed.payload?.title) {
                const title = parsed.payload.title;
                const body = parsed.payload.body || '';
                void playNotificationSound();
                void presentLocalNotification(title, body);
                set({
                  liveToast: { title, body },
                });
                if (toastTimer) clearTimeout(toastTimer);
                toastTimer = setTimeout(() => set({ liveToast: null }), 4500);
              }
              void get().refreshUnreadCount(false);
              get().bumpTopic('notifications');
            } else if (
              parsed.topic === 'proposals' ||
              parsed.topic === 'meetups' ||
              parsed.topic === 'problems' ||
              parsed.topic === 'stories' ||
              parsed.topic === 'feed' ||
              parsed.topic === 'discover'
            ) {
              if (parsed.topic === 'proposals') {
                void playNotificationSound();
              }
              get().bumpTopic(parsed.topic);
            }
          } catch {
            // ignore partial chunk JSON
          }
        }
      };

      xhr.onerror = () => {
        if (running) {
          reconnectTimer = setTimeout(() => void connectSse(), 4000);
        }
      };
      xhr.onloadend = () => {
        if (running) {
          reconnectTimer = setTimeout(() => void connectSse(), 3000);
        }
      };

      xhr.send();
    };

    void connectSse();
  },

  stop: () => {
    running = false;
    if (activeXhr) {
      activeXhr.abort();
      activeXhr = null;
    }
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    set({ unreadCount: 0, liveToast: null });
  },
}));
