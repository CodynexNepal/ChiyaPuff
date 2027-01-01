import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { PostAnalyticsModal } from '../components/PostAnalyticsModal';
import { Card, EmptyState } from '../components/UI';
import { api } from '../services/api';
import { COLORS, FONTS, RADIUS, SPACING, TYPOGRAPHY } from '../theme/tokens';

const RANGES: Array<{ key: '7d' | '28d' | '90d'; label: string }> = [
  { key: '7d', label: '7 days' },
  { key: '28d', label: '28 days' },
  { key: '90d', label: '90 days' },
];

export function AnalyticsScreen() {
  const [range, setRange] = useState<'7d' | '28d' | '90d'>('28d');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [overview, setOverview] = useState<{
    profileViews: number;
    postImpressions: number;
    uniqueReach: number;
    followsGained: number;
    clicks: number;
    shares: number;
    saves: number;
  } | null>(null);
  const [topPosts, setTopPosts] = useState<
    Array<{
      targetType: 'STORY' | 'PROBLEM';
      targetId: string;
      title: string;
      impressions: number;
      uniqueReach: number;
      proposals: number;
    }>
  >([]);
  const [audience, setAudience] = useState<{
    totalSampled: number;
    privacyNotice?: string;
    byCity: Array<{ label: string; count: number }>;
    byProfession: Array<{ label: string; count: number }>;
  } | null>(null);
  const [funnel, setFunnel] = useState<Array<{ stage: string; count: number }>>([]);
  const [selectedPost, setSelectedPost] = useState<{
    targetType: 'STORY' | 'PROBLEM';
    targetId: string;
  } | null>(null);

  const loadAll = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const [meRes, topRes, audRes, impRes] = await Promise.all([
          api.get('/analytics/me', { params: { range } }),
          api.get('/analytics/me/top-posts', { params: { range } }),
          api.get('/analytics/me/audience', { params: { range } }),
          api.get('/analytics/me/impact', { params: { range } }),
        ]);
        setOverview(meRes.data?.data ?? null);
        setTopPosts(Array.isArray(topRes.data?.data) ? topRes.data.data : []);
        setAudience(audRes.data?.data ?? null);
        setFunnel(Array.isArray(impRes.data?.data?.funnel) ? impRes.data.data.funnel : []);
      } catch {
        setOverview(null);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [range],
  );

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const maxFunnel = Math.max(1, ...funnel.map((f) => f.count));

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadAll(true)} />}
    >
      <View style={styles.centered}>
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
          <ActivityIndicator color={COLORS.primary} style={{ marginTop: 32 }} />
        ) : !overview ? (
          <EmptyState
            icon="bar-chart-outline"
            title="Analytics unavailable"
            subtitle="Check your connection or publish a post to start tracking reach."
          />
        ) : (
          <>
            <Card style={styles.card}>
              <Text style={styles.sectionTitle}>Overview</Text>
              <View style={styles.kpiGrid}>
                <View style={styles.kpiBox}>
                  <Text style={styles.kpiVal}>{overview.postImpressions}</Text>
                  <Text style={styles.kpiLabel}>Post Impressions</Text>
                </View>
                <View style={styles.kpiBox}>
                  <Text style={styles.kpiVal}>{overview.uniqueReach}</Text>
                  <Text style={styles.kpiLabel}>Unique Reach</Text>
                </View>
                <View style={styles.kpiBox}>
                  <Text style={styles.kpiVal}>{overview.profileViews}</Text>
                  <Text style={styles.kpiLabel}>Profile Views</Text>
                </View>
                <View style={styles.kpiBox}>
                  <Text style={styles.kpiVal}>{overview.followsGained}</Text>
                  <Text style={styles.kpiLabel}>Followers Gained</Text>
                </View>
              </View>
            </Card>

            <Card style={styles.card}>
              <Text style={styles.sectionTitle}>Real-World Impact Funnel</Text>
              <View style={{ gap: 10, marginTop: 4 }}>
                {funnel.map((step) => {
                  const pct = Math.max(4, Math.round((step.count / maxFunnel) * 100));
                  return (
                    <View key={step.stage}>
                      <View style={styles.funnelLabelRow}>
                        <Text style={styles.funnelStage}>{step.stage}</Text>
                        <Text style={styles.funnelCount}>{step.count}</Text>
                      </View>
                      <View style={styles.funnelTrack}>
                        <View style={[styles.funnelBar, { width: `${pct}%` }]} />
                      </View>
                    </View>
                  );
                })}
              </View>
            </Card>

            <Card style={styles.card}>
              <Text style={styles.sectionTitle}>Top Posts</Text>
              {topPosts.length === 0 ? (
                <Text style={styles.mutedText}>No post impressions recorded in this window.</Text>
              ) : (
                topPosts.map((p) => (
                  <TouchableOpacity
                    key={`${p.targetType}:${p.targetId}`}
                    onPress={() =>
                      setSelectedPost({ targetType: p.targetType, targetId: p.targetId })
                    }
                    style={styles.topPostRow}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.topPostTitle} numberOfLines={1}>
                        {p.title}
                      </Text>
                      <Text style={styles.topPostMeta}>
                        {p.impressions} impressions · {p.uniqueReach} reach · {p.proposals} proposals
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))
              )}
            </Card>

            <Card style={styles.card}>
              <Text style={styles.sectionTitle}>Audience Breakdown</Text>
              {audience?.privacyNotice ? (
                <Text style={styles.mutedText}>{audience.privacyNotice}</Text>
              ) : (
                <View style={{ gap: 8 }}>
                  {audience?.byCity.map((c) => (
                    <View key={`c-${c.label}`} style={styles.audRow}>
                      <Text style={styles.audLabel}>{c.label}</Text>
                      <Text style={styles.audCount}>{c.count}</Text>
                    </View>
                  ))}
                  {audience?.byProfession.map((p) => (
                    <View key={`p-${p.label}`} style={styles.audRow}>
                      <Text style={styles.audLabel}>{p.label}</Text>
                      <Text style={styles.audCount}>{p.count}</Text>
                    </View>
                  ))}
                </View>
              )}
            </Card>
          </>
        )}
      </View>

      <PostAnalyticsModal
        visible={selectedPost !== null}
        targetType={selectedPost?.targetType ?? 'STORY'}
        postId={selectedPost?.targetId ?? null}
        onClose={() => setSelectedPost(null)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.md, paddingBottom: 80 },
  centered: { width: '100%', maxWidth: 600, alignSelf: 'center', gap: 12 },
  rangeRow: { flexDirection: 'row', gap: 8 },
  rangePill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  rangePillActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  rangeText: { fontFamily: FONTS.sansSemiBold, fontSize: 12.5, color: COLORS.dark },
  rangeTextActive: { color: COLORS.surface },
  card: { padding: 20, marginBottom: 0, borderRadius: 18 },
  sectionTitle: { ...TYPOGRAPHY.h3, color: COLORS.dark, marginBottom: 12 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiBox: {
    width: '48%',
    backgroundColor: COLORS.background,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  kpiVal: { ...TYPOGRAPHY.h2, color: COLORS.dark, fontVariant: ['tabular-nums'] },
  kpiLabel: { fontFamily: FONTS.sansMedium, fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  funnelLabelRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  funnelStage: { fontFamily: FONTS.sansMedium, fontSize: 13, color: COLORS.dark },
  funnelCount: { fontFamily: FONTS.sansBold, fontSize: 13, color: COLORS.primary, fontVariant: ['tabular-nums'] },
  funnelTrack: { height: 8, backgroundColor: COLORS.surfaceMuted, borderRadius: 4, overflow: 'hidden' },
  funnelBar: { height: '100%', backgroundColor: COLORS.primary, borderRadius: 4 },
  topPostRow: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.surfaceMuted },
  topPostTitle: { fontFamily: FONTS.sansSemiBold, fontSize: 14, color: COLORS.dark },
  topPostMeta: { fontFamily: FONTS.sansRegular, fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  mutedText: { ...TYPOGRAPHY.caption, color: COLORS.textSecondary },
  audRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  audLabel: { fontFamily: FONTS.sansMedium, fontSize: 13, color: COLORS.dark },
  audCount: { fontFamily: FONTS.sansSemiBold, fontSize: 13, color: COLORS.primary },
});
