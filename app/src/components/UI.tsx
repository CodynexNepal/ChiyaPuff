import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { resolveMediaUrl } from '../services/api';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../theme/tokens';

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  icon,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'dark' | 'outline' | 'danger' | 'soft';
  loading?: boolean;
  disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  style?: ViewStyle;
}) {
  const bg =
    variant === 'primary'
      ? COLORS.primary
      : variant === 'dark'
        ? COLORS.dark
        : variant === 'danger'
          ? COLORS.error
          : variant === 'soft'
            ? COLORS.primarySoft
            : COLORS.surface;

  const textColor =
    variant === 'primary' || variant === 'dark' || variant === 'danger'
      ? COLORS.surface
      : variant === 'soft'
        ? COLORS.primary
        : COLORS.dark;

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.82}
      accessibilityRole="button"
      style={[
        styles.button,
        variant !== 'outline' && variant !== 'soft' ? SHADOWS.sm : null,
        {
          backgroundColor: bg,
          borderColor: variant === 'outline' ? COLORS.border : 'transparent',
          borderWidth: variant === 'outline' ? 1.2 : 0,
          opacity: disabled || loading ? 0.55 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={textColor} size="small" />
      ) : (
        <View style={styles.buttonInner}>
          {icon ? (
            <Ionicons name={icon} size={17} color={textColor} style={{ marginRight: 6 }} />
          ) : null}
          <Text
            style={[styles.buttonText, { color: textColor }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.82}
          >
            {title}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

export const Input = React.forwardRef<
  React.ComponentRef<typeof TextInput>,
  TextInputProps & { label: string; error?: string }
>(function Input({ label, error, ...props }, ref) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.inputGroup}>
      <Text style={styles.inputLabel}>{label}</Text>
      <TextInput
        ref={ref}
        placeholderTextColor={COLORS.textSecondary}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          styles.input,
          props.multiline && styles.inputMultiline,
          focused && { borderColor: COLORS.primary, backgroundColor: COLORS.surface },
          error ? { borderColor: COLORS.error } : null,
        ]}
        {...props}
      />
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
});

export function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  return <View style={[styles.card, SHADOWS.sm, style]}>{children}</View>;
}

export function Avatar({
  name,
  uri,
  size = 44,
}: {
  name?: string | null;
  uri?: string | null;
  size?: number;
}) {
  const initials = (name || 'CP')
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const resolved = resolveMediaUrl(uri);

  if (resolved) {
    return (
      <Image
        source={{ uri: resolved }}
        style={[
          styles.avatar,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
          },
        ]}
        resizeMode="cover"
      />
    );
  }

  return (
    <View
      style={[
        styles.avatar,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
        },
      ]}
    >
      <Text style={[styles.avatarText, { fontSize: Math.round(size * 0.34) }]}>
        {initials}
      </Text>
    </View>
  );
}

export function Tag({ label, active = false }: { label: string; active?: boolean }) {
  return (
    <View
      style={[
        styles.tag,
        {
          backgroundColor: active ? COLORS.accentSoft : COLORS.surfaceMuted,
          borderColor: active ? COLORS.accent : 'transparent',
        },
      ]}
    >
      <Text style={[styles.tagText, active && { color: COLORS.primary, fontFamily: FONTS.sansSemiBold }]}>
        {label}
      </Text>
    </View>
  );
}

export function EmptyState({
  title,
  subtitle,
  icon = 'cafe-outline',
}: {
  title: string;
  subtitle: string;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={28} color={COLORS.primary} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptySubtitle}>{subtitle}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 1,
  },
  buttonText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 14,
    flexShrink: 1,
    textAlign: 'center',
  },
  inputGroup: {
    marginBottom: 14,
  },
  inputLabel: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    color: COLORS.dark,
    marginBottom: 6,
  },
  input: {
    minHeight: 48,
    borderRadius: RADIUS.md,
    borderWidth: 1.2,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: FONTS.sansRegular,
    fontSize: 14.5,
    color: COLORS.dark,
  },
  inputMultiline: {
    minHeight: 100,
    textAlignVertical: 'top',
  },
  errorText: {
    marginTop: 5,
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    color: COLORS.error,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 18,
    marginBottom: 14,
  },
  avatar: {
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: FONTS.sansBold,
    color: COLORS.surface,
  },
  tag: {
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 5,
    marginRight: 6,
    marginBottom: 6,
  },
  tagText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    color: COLORS.dark,
  },
  empty: {
    paddingVertical: 48,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.dark,
    marginBottom: 6,
    textAlign: 'center',
  },
  emptySubtitle: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
});
