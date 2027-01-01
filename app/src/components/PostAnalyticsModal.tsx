import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../services/api';
import { COLORS, FONTS, RADIUS, SPACING, TYPOGRAPHY } from '../theme/tokens';

interface PostAnalyticsData {
  postId: string;
  targetType: 'STORY' | 'PROBLEM';
  title: string;
  range: string;
  metrics: {
    impressions: number;
    uniqueReach: number;
    totalEngagements: number;
    engagementRate: number;
    ctr: number;
    reactions: number;
    comments: number;
    clicks: number;
    shares: number;
    saves: number;
    profileVisits: number;
    followsGained: number;
    proposals: number;
    meetups: number;
  };
  comparison: {
    impressionsDelta: number;
    engagementsDelta: number;
  };
  series: Array<{
    day: string;
    impressions: number;
    cumulativeImpressions: number;
    uniqueReach: number;
  }>;
}

const RANGES: Array<{ key: '7d' | '28d' | '90d'; label: string }> = [
  { key: '7d', label: '7 days' },
  { key: '28d', label: '28 days' },
  { key: '90d', label: '90 days' },
];

export function PostAnalyticsModal({
  visible,
  targetType,
  postId,
  onClose,
}: {
  visible: boolean;
  targetType: 'STORY' | 'PROBLEM';
  postId: string | null;
  onClose: () => void;
}) {
  const [range, setRange] = useState<'7d' | '28d' | '90d'>('28d');
  const [chartMode, setChartMode] = useState<'daily' | 'cumulative'>('daily');
  const [data, setData] = useState<PostAnalyticsData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    if (!postId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/analytics/posts/${targetType}/${postId}`, {
        params: { range },
      });
      setData(res.data?.data ?? null);
    } catch {
      setError('Could not load post analytics right now.');
    } finally {
      setLoading(false);
    }
  }, [postId, targetType, range]);

  useEffect(() => {
    if (visible && postId) {
      void loadAnalytics();
    }
  }, [visible, postId, loadAnalytics]);

  const series = data?.series ?? [];
  const maxBar = Math.max(
    1,
    ...series.map((s) => (chartMode === 'daily' ? s.impressions : s.cumulativeImpressions)),
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.headerTitle}>Post Analytics</Text>
              <Text style={styles.headerSub} numberOfLines={1}>
                {data?.title || 'Performance & Real-World Impact'}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={COLORS.dark} />
            </TouchableOpacity>
          </View>

          <View style={styles.rangeRow}>
            {RANGES.map((r) => {
              const active = range === r.key;
              return (
                <TouchableOpacity
                  key={r.key}
                  onPress={() => setRange(r.key)}
                  style={[styles.rangePill, active && styles.rangePillActive]}
                >
                  <Text style={[styles.rangeText, active && styles.rangeTextActive]}>
                    {r.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {loading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator color={COLORS.primary} />
            </View>
          ) : error ? (
            <View style={styles.centerBox}>
              <Text style={styles.errorText}>{error}</Text>
              <TouchableOpacity onPress={loadAnalytics} style={styles.retryBtn}>
                <Text style={styles.retryText}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : data ? (
            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
              <View style={styles.kpiGrid}>
                <View style={styles.kpiCard}>
                  <Text style={styles.kpiValue}>{data.metrics.impressions}</Text>
                  <Text style={styles.kpiLabel}>Impressions</Text>
                  <Text style={styles.kpiDelta}>
                    {data.comparison.impressionsDelta >= 0 ? '+' : ''}
                    {data.comparison.impressionsDelta} vs prev
                  </Text>
                </View>
                <View style={styles.kpiCard}>
                  <Text style={styles.kpiValue}>{data.metrics.uniqueReach}</Text>
                  <Text style={styles.kpiLabel}>Unique Reach</Text>
                  <Text style={styles.kpiHint}>Distinct people</Text>
                </View>
                <View style={styles.kpiCard}>
                  <Text style={styles.kpiValue}>{data.metrics.engagementRate}%</Text>
                  <Text style={styles.kpiLabel}>Engagement Rate</Text>
                  <Text style={styles.kpiHint}>
                    {data.metrics.totalEngagements} interactions
                  </Text>
                </View>
                <View style={styles.kpiCard}>
                  <Text style={styles.kpiValue}>{data.metrics.ctr}%</Text>
                  <Text style={styles.kpiLabel}>Click Rate (CTR)</Text>
                  <Text style={styles.kpiHint}>{data.metrics.clicks} clicks</Text>
                </View>
              </View>

              <View style={styles.chartCard}>
                <View style={styles.chartHeader}>
                  <Text style={styles.sectionHeading}>Trend</Text>
                  <View style={styles.modeSwitch}>
                    {(['daily', 'cumulative'] as const).map((m) => (
                      <TouchableOpacity
                        key={m}
                        onPress={() => setChartMode(m)}
                        style={[styles.modeBtn, chartMode === m && styles.modeBtnActive]}
                      >
                        <Text
                          style={[
                            styles.modeText,
                            chartMode === m && { color: COLORS.surface },
                          ]}
                        >
                          {m === 'daily' ? 'Daily' : 'Cumulative'}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
                <View style={styles.barsRow}>
                  {series.slice(-14).map((pt) => {
                    const val =
                      chartMode === 'daily' ? pt.impressions : pt.cumulativeImpressions;
                    const heightPct = Math.max(6, Math.round((val / maxBar) * 100));
                    return (
                      <View key={pt.day} style={styles.barCol}>
                        <View style={styles.barTrack}>
                          <View style={[styles.barFill, { height: `${heightPct}%` }]} />
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>

              <View style={styles.breakdownCard}>
                <Text style={styles.sectionHeading}>Engagement &amp; Outcomes</Text>
                {[
                  ['Reactions', data.metrics.reactions],
                  ['Comments', data.metrics.comments],
                  ['Shares', data.metrics.shares],
                  ['Saves / Bookmarks', data.metrics.saves],
                  ['Profile Visits', data.metrics.profileVisits],
                  ['Followers Gained', data.metrics.followsGained],
                  ['Tea Proposals', data.metrics.proposals],
                  ['Confirmed Meetups', data.metrics.meetups],
                ].map(([label, val]) => (
                  <View key={String(label)} style={styles.metricRow}>
                    <Text style={styles.metricRowLabel}>{label}</Text>
                    <Text style={styles.metricRowValue}>{val}</Text>
                  </View>
                ))}
              </View>
            </ScrollView>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.48)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '88%',
    minHeight: 420,
    paddingBottom: SPACING.lg,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    alignSelf: 'center',
    marginTop: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 12,
  },
  headerTitle: { ...TYPOGRAPHY.h3, color: COLORS.dark },
  headerSub: { ...TYPOGRAPHY.caption, color: COLORS.textSecondary, marginTop: 2 },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rangeRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  rangePill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  rangePillActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  rangeText: { fontFamily: FONTS.sansSemiBold, fontSize: 12, color: COLORS.dark },
  rangeTextActive: { color: COLORS.surface },
  centerBox: { padding: 40, alignItems: 'center', justifyContent: 'center' },
  errorText: { fontFamily: FONTS.sansMedium, fontSize: 13, color: COLORS.error },
  retryBtn: {
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primarySoft,
  },
  retryText: { fontFamily: FONTS.sansSemiBold, fontSize: 13, color: COLORS.primary },
  content: { paddingHorizontal: 20, gap: 14, paddingBottom: 24 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    width: '48%',
    backgroundColor: COLORS.background,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  kpiValue: { ...TYPOGRAPHY.h2, color: COLORS.dark, fontVariant: ['tabular-nums'] },
  kpiLabel: { fontFamily: FONTS.sansSemiBold, fontSize: 12.5, color: COLORS.dark, marginTop: 2 },
  kpiDelta: { fontFamily: FONTS.sansMedium, fontSize: 11.5, color: COLORS.accent, marginTop: 4 },
  kpiHint: { fontFamily: FONTS.sansRegular, fontSize: 11.5, color: COLORS.textSecondary, marginTop: 4 },
  chartCard: {
    backgroundColor: COLORS.background,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chartHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  sectionHeading: { fontFamily: FONTS.sansSemiBold, fontSize: 13.5, color: COLORS.dark },
  modeSwitch: { flexDirection: 'row', gap: 4 },
  modeBtn: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8, backgroundColor: COLORS.surface },
  modeBtnActive: { backgroundColor: COLORS.primary },
  modeText: { fontFamily: FONTS.sansSemiBold, fontSize: 11, color: COLORS.dark },
  barsRow: { flexDirection: 'row', alignItems: 'flex-end', height: 76, gap: 4 },
  barCol: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  barTrack: { flex: 1, justifyContent: 'flex-end', backgroundColor: COLORS.surfaceMuted, borderRadius: 4, overflow: 'hidden' },
  barFill: { width: '100%', backgroundColor: COLORS.primary, borderRadius: 4 },
  breakdownCard: {
    backgroundColor: COLORS.background,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  metricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceMuted,
  },
  metricRowLabel: { fontFamily: FONTS.sansRegular, fontSize: 13, color: COLORS.textSecondary },
  metricRowValue: { fontFamily: FONTS.sansSemiBold, fontSize: 13.5, color: COLORS.dark, fontVariant: ['tabular-nums'] },
});
