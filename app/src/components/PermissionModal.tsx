import React from 'react';
import {
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../theme/tokens';

export interface PermissionModalProps {
  visible: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  badgeLabel?: string;
  title: string;
  subtitle: string;
  bullets?: string[];
  primaryLabel?: string;
  secondaryLabel?: string;
  showSettingsButton?: boolean;
  loading?: boolean;
  onPrimary: () => void;
  onClose: () => void;
}

export function PermissionModal({
  visible,
  icon = 'locate-outline',
  badgeLabel = 'PRIVACY FIRST',
  title,
  subtitle,
  bullets = [],
  primaryLabel = 'Continue',
  secondaryLabel = 'Not Now',
  showSettingsButton = false,
  loading = false,
  onPrimary,
  onClose,
}: PermissionModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.card, SHADOWS.md]} onPress={() => undefined}>
          <View style={styles.topDecor}>
            <View style={styles.iconHalo}>
              <View style={styles.iconBox}>
                <Ionicons name={icon} size={26} color={COLORS.primary} />
              </View>
            </View>
            <View style={styles.badge}>
              <Ionicons name="shield-checkmark" size={11} color={COLORS.success} />
              <Text style={styles.badgeText}>{badgeLabel}</Text>
            </View>
          </View>

          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>

          {bullets.length > 0 ? (
            <View style={styles.bulletsBox}>
              {bullets.map((line, idx) => (
                <View key={idx} style={styles.bulletRow}>
                  <Ionicons
                    name="checkmark-circle"
                    size={16}
                    color={COLORS.success}
                    style={{ marginTop: 1 }}
                  />
                  <Text style={styles.bulletText}>{line}</Text>
                </View>
              ))}
            </View>
          ) : null}

          <View style={styles.actions}>
            {showSettingsButton ? (
              <TouchableOpacity
                onPress={() => {
                  onClose();
                  void Linking.openSettings();
                }}
                style={styles.primaryBtn}
                activeOpacity={0.88}
              >
                <Ionicons name="settings-outline" size={16} color={COLORS.surface} />
                <Text style={styles.primaryText}>Open Settings</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                onPress={onPrimary}
                disabled={loading}
                style={[styles.primaryBtn, loading && { opacity: 0.65 }]}
                activeOpacity={0.88}
              >
                <Text style={styles.primaryText}>
                  {loading ? 'Checking...' : primaryLabel}
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              onPress={onClose}
              style={styles.secondaryBtn}
              activeOpacity={0.8}
            >
              <Text style={styles.secondaryText}>{secondaryLabel}</Text>
            </TouchableOpacity>
          </View>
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
    borderRadius: 24,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 22,
  },
  topDecor: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  iconHalo: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.successSoft,
  },
  badgeText: {
    fontFamily: FONTS.sansBold,
    fontSize: 10.5,
    letterSpacing: 0.7,
    color: COLORS.success,
  },
  title: {
    ...TYPOGRAPHY.h2,
    color: COLORS.dark,
    marginBottom: 6,
  },
  subtitle: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
    lineHeight: 21,
  },
  bulletsBox: {
    marginTop: 14,
    padding: 12,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 9,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  bulletText: {
    flex: 1,
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.dark,
  },
  actions: {
    marginTop: 18,
    gap: 8,
  },
  primaryBtn: {
    height: 48,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 15,
    color: COLORS.surface,
  },
  secondaryBtn: {
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 14,
    color: COLORS.textSecondary,
  },
});
