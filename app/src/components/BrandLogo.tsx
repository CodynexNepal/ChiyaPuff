import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { COLORS, FONTS } from '../theme/tokens';

export function BrandLogo({
  size = 44,
  showWordmark = false,
}: {
  size?: number;
  showWordmark?: boolean;
}) {
  return (
    <View style={styles.row}>
      <Image
        source={require('../../assets/icon.png')}
        style={[
          styles.icon,
          { width: size, height: size, borderRadius: Math.round(size * 0.24) },
        ]}
        accessibilityLabel="Cup of Tea logo"
      />
      {showWordmark ? (
        <Text style={styles.wordmark}>Cup of Tea</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  icon: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  wordmark: {
    fontFamily: FONTS.displayBold,
    fontSize: 20,
    lineHeight: 26,
    color: COLORS.dark,
  },
});
