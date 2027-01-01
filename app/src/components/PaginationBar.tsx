import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../theme/tokens';

function getPageTokens(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 5) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const tokens: Array<number | 'ellipsis'> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) tokens.push('ellipsis');
  for (let p = start; p <= end; p++) tokens.push(p);
  if (end < total - 1) tokens.push('ellipsis');
  tokens.push(total);
  return tokens;
}

export function PaginationBar({
  page,
  totalPages,
  totalItems,
  onPageChange,
  loading = false,
}: {
  page: number;
  totalPages: number;
  totalItems?: number;
  onPageChange: (nextPage: number) => void;
  loading?: boolean;
}) {
  if (totalPages <= 1) return null;

  const tokens = getPageTokens(page, totalPages);
  const canPrev = page > 1 && !loading;
  const canNext = page < totalPages && !loading;

  return (
    <View style={styles.wrap}>
      <View style={[styles.bar, SHADOWS.sm]}>
        <TouchableOpacity
          onPress={() => canPrev && onPageChange(page - 1)}
          disabled={!canPrev}
          style={[styles.navBtn, !canPrev && styles.navBtnDisabled]}
          accessibilityLabel="Previous page"
        >
          <Ionicons
            name="chevron-back"
            size={16}
            color={canPrev ? COLORS.dark : COLORS.textSecondary}
          />
        </TouchableOpacity>

        <View style={styles.pagesRow}>
          {tokens.map((tok, idx) =>
            tok === 'ellipsis' ? (
              <Text key={`e-${idx}`} style={styles.ellipsis}>
                ···
              </Text>
            ) : (
              <TouchableOpacity
                key={tok}
                onPress={() => !loading && tok !== page && onPageChange(tok)}
                disabled={loading || tok === page}
                style={[styles.pagePill, tok === page && styles.pagePillActive]}
              >
                <Text
                  style={[
                    styles.pageText,
                    tok === page && styles.pageTextActive,
                  ]}
                >
                  {tok}
                </Text>
              </TouchableOpacity>
            ),
          )}
        </View>

        <TouchableOpacity
          onPress={() => canNext && onPageChange(page + 1)}
          disabled={!canNext}
          style={[styles.navBtn, !canNext && styles.navBtnDisabled]}
          accessibilityLabel="Next page"
        >
          <Ionicons
            name="chevron-forward"
            size={16}
            color={canNext ? COLORS.dark : COLORS.textSecondary}
          />
        </TouchableOpacity>
      </View>

      <Text style={styles.caption}>
        Page {page} of {totalPages}
        {typeof totalItems === 'number' ? ` · ${totalItems} total` : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    marginTop: 18,
    marginBottom: 8,
    gap: 8,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 5,
    gap: 4,
  },
  navBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navBtnDisabled: {
    opacity: 0.4,
  },
  pagesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 2,
  },
  pagePill: {
    minWidth: 32,
    height: 32,
    borderRadius: 16,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pagePillActive: {
    backgroundColor: COLORS.primary,
  },
  pageText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    color: COLORS.dark,
  },
  pageTextActive: {
    color: COLORS.surface,
  },
  ellipsis: {
    fontFamily: FONTS.sansBold,
    fontSize: 12,
    color: COLORS.textSecondary,
    paddingHorizontal: 4,
  },
  caption: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  infiniteWrap: {
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  endText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
});

export function InfiniteScrollFooter({
  loadingMore,
  hasMore,
  itemCount,
  endLabel = "You've reached the end",
}: {
  loadingMore: boolean;
  hasMore: boolean;
  itemCount: number;
  endLabel?: string;
}) {
  if (loadingMore) {
    return (
      <View style={styles.infiniteWrap}>
        <ActivityIndicator size="small" color={COLORS.primary} />
      </View>
    );
  }
  if (!hasMore && itemCount > 0) {
    return (
      <View style={styles.infiniteWrap}>
        <Text style={styles.endText}>{endLabel}</Text>
      </View>
    );
  }
  return null;
}
