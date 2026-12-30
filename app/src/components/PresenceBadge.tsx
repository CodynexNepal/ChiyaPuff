import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, FONTS, RADIUS } from '../theme/tokens';

export function PresenceBadge({
  isOnline,
  labelOnline = 'Active',
  labelOffline = 'Inactive',
  size = 'sm',
}: {
  isOnline?: boolean;
  labelOnline?: string;
  labelOffline?: string;
  size?: 'sm' | 'md';
}) {
  const isMd = size === 'md';

  return (
    <View
      style={[
        styles.pill,
        isMd && styles.pillMd,
        isOnline ? styles.pillActive : styles.pillInactive,
      ]}
    >
      <View
        style={[
          isMd ? styles.dotMd : styles.dotSm,
          isOnline ? styles.dotActive : styles.dotInactive,
        ]}
      />
      <Text
        style={[
          styles.label,
          isMd && styles.labelMd,
          { color: isOnline ? COLORS.success : COLORS.textSecondary },
        ]}
        numberOfLines={1}
      >
        {isOnline ? labelOnline : labelOffline}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    flexShrink: 0,
    gap: 5,
    paddingHorizontal: 8,
    height: 22,
    borderRadius: RADIUS.pill,
  },
  pillMd: {
    paddingHorizontal: 11,
    height: 26,
    gap: 6,
  },
  pillActive: {
    backgroundColor: COLORS.successSoft,
    borderWidth: 1,
    borderColor: 'rgba(33, 134, 90, 0.22)',
  },
  pillInactive: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  dotSm: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  dotMd: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  dotActive: {
    backgroundColor: COLORS.success,
  },
  dotInactive: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: COLORS.textSecondary,
  },
  label: {
    fontFamily: FONTS.sansBold,
    fontSize: 10.5,
    lineHeight: 12,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  labelMd: {
    fontSize: 11.5,
    lineHeight: 14,
  },
});
