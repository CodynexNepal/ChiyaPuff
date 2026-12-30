import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../services/api';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../theme/tokens';

interface PrefsState {
  pushEnabled: boolean;
  emailEnabled: boolean;
  inAppEnabled: boolean;
  proposalAlerts: boolean;
  meetupReminders: boolean;
  communityActivity: boolean;
}

const DEFAULT_PREFS: PrefsState = {
  pushEnabled: true,
  emailEnabled: true,
  inAppEnabled: true,
  proposalAlerts: true,
  meetupReminders: true,
  communityActivity: true,
};

const PREF_ROWS: Array<{ key: keyof PrefsState; label: string; desc: string }> = [
  { key: 'pushEnabled', label: 'Push Notifications', desc: 'Alerts on your phone lock screen' },
  { key: 'inAppEnabled', label: 'In-App Alerts', desc: 'Live banners and sound inside the app' },
  { key: 'emailEnabled', label: 'Email Updates', desc: 'Important account and meetup emails' },
  { key: 'proposalAlerts', label: 'Chiya Proposals', desc: 'New invites, accepts, and replies' },
  { key: 'meetupReminders', label: 'Meetup Reminders', desc: 'Upcoming confirmed meetup reminders' },
  { key: 'communityActivity', label: 'Community Activity', desc: 'Followers, comments, and reactions' },
];

export function NotificationPrefsModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const [prefs, setPrefs] = useState<PrefsState>(DEFAULT_PREFS);
  const [loading, setLoading] = useState(false);
  const [savingKey, setSavingKey] = useState<keyof PrefsState | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadPrefs = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.get('/notifications/preferences');
      const d = res.data?.data;
      if (d) {
        setPrefs({
          pushEnabled: Boolean(d.pushEnabled),
          emailEnabled: Boolean(d.emailEnabled),
          inAppEnabled: Boolean(d.inAppEnabled),
          proposalAlerts: Boolean(d.proposalAlerts),
          meetupReminders: Boolean(d.meetupReminders),
          communityActivity: Boolean(d.communityActivity),
        });
      }
    } catch {
      setErrorMsg('Could not load notification preferences.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (visible) {
      void loadPrefs();
    }
  }, [visible, loadPrefs]);

  const togglePref = async (key: keyof PrefsState, value: boolean) => {
    const prev = prefs;
    setPrefs((curr) => ({ ...curr, [key]: value }));
    setSavingKey(key);
    setErrorMsg(null);
    try {
      await api.put('/notifications/preferences', { [key]: value });
    } catch {
      setPrefs(prev);
      setErrorMsg('Failed to save setting. Please try again.');
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.card, SHADOWS.md]} onPress={() => undefined}>
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Notification Settings</Text>
              <Text style={styles.subtitle}>Choose what updates you receive</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={COLORS.dark} />
            </TouchableOpacity>
          </View>

          {loading ? (
            <View style={styles.loaderWrap}>
              <ActivityIndicator color={COLORS.primary} />
            </View>
          ) : (
            <View style={styles.list}>
              {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}
              {PREF_ROWS.map((row, idx) => (
                <View
                  key={row.key}
                  style={[styles.row, idx === PREF_ROWS.length - 1 && { borderBottomWidth: 0 }]}
                >
                  <View style={{ flex: 1, marginRight: 12 }}>
                    <Text style={styles.rowLabel}>{row.label}</Text>
                    <Text style={styles.rowDesc}>{row.desc}</Text>
                  </View>
                  <Switch
                    value={prefs[row.key]}
                    disabled={savingKey === row.key}
                    onValueChange={(val) => void togglePref(row.key, val)}
                    trackColor={{ false: COLORS.border, true: COLORS.primary }}
                    thumbColor={COLORS.surface}
                  />
                </View>
              ))}
            </View>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(16, 16, 16, 0.5)',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  title: { ...TYPOGRAPHY.h2, color: COLORS.dark },
  subtitle: { ...TYPOGRAPHY.caption, color: COLORS.textSecondary, marginTop: 2 },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loaderWrap: { paddingVertical: 36, alignItems: 'center' },
  list: { marginTop: 4 },
  errorText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12.5,
    color: COLORS.error,
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  rowLabel: { fontFamily: FONTS.sansSemiBold, fontSize: 14, color: COLORS.dark },
  rowDesc: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
});
