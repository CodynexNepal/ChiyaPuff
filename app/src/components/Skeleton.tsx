import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View, ViewStyle } from 'react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';

export function SkeletonBox({
  width = '100%',
  height = 16,
  borderRadius = RADIUS.sm,
  style,
}: {
  width?: number | `${number}%`;
  height?: number;
  borderRadius?: number;
  style?: ViewStyle;
}) {
  const opacity = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.95,
          duration: 750,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.45,
          duration: 750,
          useNativeDriver: true,
        }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: COLORS.border,
          opacity,
        },
        style,
      ]}
    />
  );
}

export function CardListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <View style={styles.wrap}>
      {Array.from({ length: count }).map((_, idx) => (
        <View key={idx} style={styles.card}>
          <View style={styles.row}>
            <SkeletonBox width={44} height={44} borderRadius={12} />
            <View style={{ flex: 1, marginLeft: 12, gap: 8 }}>
              <SkeletonBox width="58%" height={15} />
              <SkeletonBox width="38%" height={12} />
            </View>
          </View>
          <SkeletonBox width="100%" height={13} style={{ marginTop: 14 }} />
          <SkeletonBox width="82%" height={13} style={{ marginTop: 8 }} />
          <View style={styles.footer}>
            <SkeletonBox width="42%" height={12} />
            <SkeletonBox width={108} height={34} borderRadius={10} />
          </View>
        </View>
      ))}
    </View>
  );
}

export function ProfileSkeleton() {
  return (
    <View style={styles.wrap}>
      <View style={[styles.card, { alignItems: 'center', paddingVertical: 24 }]}>
        <SkeletonBox width={76} height={76} borderRadius={38} />
        <SkeletonBox width={160} height={20} style={{ marginTop: 14 }} />
        <SkeletonBox width={210} height={14} style={{ marginTop: 8 }} />
        <View style={[styles.row, { width: '100%', marginTop: 22, justifyContent: 'space-around' }]}>
          <SkeletonBox width={54} height={32} />
          <SkeletonBox width={54} height={32} />
          <SkeletonBox width={54} height={32} />
        </View>
      </View>
      <View style={styles.card}>
        <SkeletonBox width={70} height={12} style={{ marginBottom: 10 }} />
        <SkeletonBox width="100%" height={14} />
        <SkeletonBox width="85%" height={14} style={{ marginTop: 8 }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: SPACING.md },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    marginBottom: 12,
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  chatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 12,
  },
  chatThreadWrap: {
    paddingHorizontal: SPACING.md,
    paddingVertical: 14,
    gap: 14,
  },
});

export function ChatListSkeleton({ count = 6 }: { count?: number }) {
  return (
    <View style={{ paddingHorizontal: SPACING.md }}>
      {Array.from({ length: count }).map((_, idx) => (
        <View key={idx} style={styles.chatRow}>
          <SkeletonBox width={48} height={48} borderRadius={24} />
          <View style={{ flex: 1, gap: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <SkeletonBox width="45%" height={14} />
              <SkeletonBox width={42} height={11} />
            </View>
            <SkeletonBox width="72%" height={12} />
          </View>
        </View>
      ))}
    </View>
  );
}

export function ChatThreadSkeleton() {
  const bubbles = [
    { mine: false, width: '68%' as const, height: 42 },
    { mine: true, width: '56%' as const, height: 38 },
    { mine: false, width: '74%' as const, height: 54 },
    { mine: true, width: '62%' as const, height: 40 },
    { mine: false, width: '50%' as const, height: 36 },
  ];
  return (
    <View style={styles.chatThreadWrap}>
      {bubbles.map((b, idx) => (
        <View key={idx} style={{ alignItems: b.mine ? 'flex-end' : 'flex-start' }}>
          <SkeletonBox width={b.width} height={b.height} borderRadius={RADIUS.lg} />
        </View>
      ))}
    </View>
  );
}
