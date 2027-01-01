import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from './UI';
import { resolveMediaUrl } from '../services/api';
import { COLORS, FONTS, RADIUS, SHADOWS, TYPOGRAPHY } from '../theme/tokens';
import { FeedItem, ProblemItem, StoryItem } from '../types';

function formatFeedDate(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

interface FeedCardProps {
  item: FeedItem;
  index: number;
  currentUserId?: string;
  isExpanded: boolean;
  isBookmarked: boolean;
  followBusy?: boolean;
  onToggleExpand: (id: string) => void;
  onPressAuthor: (authorId: string) => void;
  onToggleFollow: (authorId: string, currentlyFollowing: boolean) => void;
  onOpenMenu: (item: FeedItem) => void;
  onPressImage: (url: string) => void;
  onToggleReaction: (item: FeedItem, type: 'LIKE' | 'DISLIKE') => void;
  onOpenComments: (item: FeedItem) => void;
  onToggleBookmark: (id: string) => void;
  onShare: (title: string) => void;
  onViewAnalytics?: (item: FeedItem) => void;
}

export const FeedCard = React.memo(function FeedCard({
  item,
  index,
  currentUserId,
  isExpanded,
  isBookmarked,
  followBusy = false,
  onToggleExpand,
  onPressAuthor,
  onToggleFollow,
  onOpenMenu,
  onPressImage,
  onToggleReaction,
  onOpenComments,
  onToggleBookmark,
  onShare,
  onViewAnalytics,
}: FeedCardProps) {
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(width - 32, 600);
  const mediaWidth = cardWidth - 40;

  const isStory = item.itemType === 'STORY';
  const payload = item.payload as StoryItem & ProblemItem;
  const authorId = payload.author?.id;
  const isMine = Boolean(authorId && authorId === currentUserId);

  const mediaUrls = isStory
    ? (payload.media ?? [])
        .map((m) => resolveMediaUrl(m.imageUrl))
        .filter((u): u is string => Boolean(u))
    : [];

  const [activeSlide, setActiveSlide] = useState(0);
  const entranceAnim = useRef(new Animated.Value(0)).current;
  const likeScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.timing(entranceAnim, {
      toValue: 1,
      duration: 240,
      delay: Math.min(index * 35, 180),
      useNativeDriver: true,
    }).start();
  }, [entranceAnim, index]);

  const handleLikePress = () => {
    Animated.sequence([
      Animated.spring(likeScale, {
        toValue: 1.24,
        speed: 40,
        bounciness: 10,
        useNativeDriver: true,
      }),
      Animated.spring(likeScale, {
        toValue: 1,
        speed: 30,
        bounciness: 6,
        useNativeDriver: true,
      }),
    ]).start();
    onToggleReaction(item, 'LIKE');
  };

  const fullText =
    (isStory
      ? payload.content && payload.content !== payload.summary
        ? `${payload.summary}\n\n${payload.content}`
        : payload.summary
      : payload.description) || '';
  const isLongPost = fullText.length > 140 || fullText.includes('\n');
  const visibleText =
    isLongPost && !isExpanded ? `${fullText.slice(0, 140).trimEnd()} ` : fullText;

  const isLiked = item.reactions.myReaction === 'LIKE';
  const isDisliked = item.reactions.myReaction === 'DISLIKE';
  const commentsCount =
    item.commentsCount ?? (!isStory ? payload._count?.comments ?? 0 : 0);

  return (
    <Animated.View
      style={[
        styles.card,
        SHADOWS.sm,
        {
          opacity: entranceAnim,
          transform: [
            {
              translateY: entranceAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [10, 0],
              }),
            },
          ],
        },
      ]}
    >
      {/* Card Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.authorTap}
          activeOpacity={0.75}
          onPress={() => {
            if (authorId) onPressAuthor(authorId);
          }}
        >
          <Avatar
            name={payload.author?.profile?.fullName}
            uri={payload.author?.profile?.avatarUrl}
            size={42}
          />
          <View style={styles.authorCol}>
            <View style={styles.nameRow}>
              <Text style={styles.authorName} numberOfLines={1}>
                {payload.author?.profile?.fullName || 'Member'}
              </Text>
              {payload.author?.isVerifiedProfile ? (
                <Ionicons name="checkmark-circle" size={14} color={COLORS.success} />
              ) : null}
            </View>
            <Text style={styles.metaText} numberOfLines={1}>
              {payload.author?.profile?.profession
                ? `${payload.author.profile.profession} · `
                : ''}
              {formatFeedDate(item.createdAt)}
            </Text>
          </View>
        </TouchableOpacity>

        <View style={styles.headerRight}>
          {!isMine && authorId ? (
            <TouchableOpacity
              onPress={() => onToggleFollow(authorId, Boolean(item.isFollowingAuthor))}
              disabled={followBusy}
              activeOpacity={0.8}
              style={[
                styles.followPill,
                item.isFollowingAuthor && styles.followPillActive,
              ]}
            >
              <Text
                style={[
                  styles.followPillText,
                  item.isFollowingAuthor && styles.followPillTextActive,
                ]}
              >
                {item.isFollowingAuthor ? 'Following' : 'Follow'}
              </Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            onPress={() => onOpenMenu(item)}
            hitSlop={10}
            style={styles.menuBtn}
            accessibilityLabel="Post options"
          >
            <Ionicons name="ellipsis-horizontal" size={18} color={COLORS.textSecondary} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Post Type Label */}
      <View style={styles.badgeRow}>
        <View style={[styles.typeBadge, !isStory && styles.problemBadge]}>
          <Text style={[styles.typeBadgeText, !isStory && styles.problemBadgeText]}>
            {isStory
              ? 'Tea Story'
              : payload.opportunityCategory === 'BUILDING_NOW'
                ? 'Building Now'
                : payload.opportunityCategory === 'COLLABORATION'
                  ? 'Collaboration'
                  : payload.opportunityCategory === 'DISCUSSION'
                    ? 'Discussion'
                    : 'Problem'}
          </Text>
        </View>
      </View>

      {/* Media Gallery */}
      {mediaUrls.length === 1 ? (
        <TouchableOpacity
          onPress={() => onPressImage(mediaUrls[0])}
          activeOpacity={0.92}
          style={styles.mediaWrap}
        >
          <Image
            source={{ uri: mediaUrls[0] }}
            style={styles.singleImage}
            resizeMode="cover"
          />
        </TouchableOpacity>
      ) : mediaUrls.length > 1 ? (
        <View style={styles.mediaWrap}>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => {
              const idx = Math.round(e.nativeEvent.contentOffset.x / Math.max(mediaWidth, 1));
              setActiveSlide(idx);
            }}
          >
            {mediaUrls.map((url, idx) => (
              <TouchableOpacity
                key={`${url}-${idx}`}
                activeOpacity={0.92}
                onPress={() => onPressImage(url)}
              >
                <Image
                  source={{ uri: url }}
                  style={[styles.singleImage, { width: mediaWidth }]}
                  resizeMode="cover"
                />
              </TouchableOpacity>
            ))}
          </ScrollView>
          <View style={styles.slideCounter}>
            <Text style={styles.slideCounterText}>
              {activeSlide + 1}/{mediaUrls.length}
            </Text>
          </View>
        </View>
      ) : null}

      {/* Content */}
      <Text style={styles.title}>{payload.title}</Text>
      {visibleText ? <Text style={styles.body}>{visibleText}</Text> : null}
      {isLongPost ? (
        <TouchableOpacity
          onPress={() => onToggleExpand(item.id)}
          style={styles.readMoreBtn}
          activeOpacity={0.75}
        >
          <Text style={styles.readMoreText}>
            {isExpanded ? 'Show less' : 'Read more'}
          </Text>
          <Ionicons
            name={isExpanded ? 'chevron-up' : 'chevron-down'}
            size={14}
            color={COLORS.primary}
          />
        </TouchableOpacity>
      ) : null}

      {isStory && payload.collaborationOutcome ? (
        <View style={styles.outcomeBox}>
          <Text style={styles.outcomeLabel}>OUTCOME</Text>
          <Text style={styles.outcomeText}>{payload.collaborationOutcome}</Text>
        </View>
      ) : null}

      {!isStory && (payload.requiredSkills?.length ?? 0) > 0 ? (
        <View style={styles.skillsRow}>
          {payload.requiredSkills.slice(0, 3).map((sk) => (
            <View key={sk} style={styles.skillChip}>
              <Text style={styles.skillChipText}>{sk}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {/* Engagement Footer */}
      <View style={styles.footer}>
        <View style={styles.footerLeft}>
          <TouchableOpacity
            onPress={handleLikePress}
            activeOpacity={0.8}
            style={[styles.actionPill, isLiked && styles.actionPillActive]}
          >
            <Animated.View style={{ transform: [{ scale: likeScale }] }}>
              <Ionicons
                name={isLiked ? 'heart' : 'heart-outline'}
                size={16}
                color={isLiked ? COLORS.surface : COLORS.dark}
              />
            </Animated.View>
            <Text style={[styles.actionText, isLiked && styles.actionTextActive]}>
              {item.reactions.likes}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => onToggleReaction(item, 'DISLIKE')}
            activeOpacity={0.8}
            style={[styles.actionPill, isDisliked && styles.actionPillActive]}
          >
            <Ionicons
              name={isDisliked ? 'thumbs-down' : 'thumbs-down-outline'}
              size={15}
              color={isDisliked ? COLORS.surface : COLORS.dark}
            />
            <Text style={[styles.actionText, isDisliked && styles.actionTextActive]}>
              {item.reactions.dislikes}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => onOpenComments(item)}
            activeOpacity={0.8}
            style={styles.actionPill}
          >
            <Ionicons name="chatbubble-outline" size={15} color={COLORS.dark} />
            <Text style={styles.actionText}>{commentsCount}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.footerRight}>
          {isMine && onViewAnalytics ? (
            <TouchableOpacity
              onPress={() => onViewAnalytics(item)}
              hitSlop={8}
              style={styles.iconActionBtn}
              accessibilityLabel="View post analytics"
            >
              <Ionicons name="bar-chart-outline" size={18} color={COLORS.primary} />
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            onPress={() => onToggleBookmark(item.id)}
            hitSlop={8}
            style={styles.iconActionBtn}
            accessibilityLabel={isBookmarked ? 'Remove bookmark' : 'Bookmark post'}
          >
            <Ionicons
              name={isBookmarked ? 'bookmark' : 'bookmark-outline'}
              size={18}
              color={isBookmarked ? COLORS.accent : COLORS.textSecondary}
            />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => onShare(payload.title)}
            hitSlop={8}
            style={styles.iconActionBtn}
            accessibilityLabel="Share post"
          >
            <Ionicons name="share-outline" size={18} color={COLORS.textSecondary} />
          </TouchableOpacity>
        </View>
      </View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 20,
    marginBottom: 14,
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  authorTap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  authorCol: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  authorName: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 15,
    color: COLORS.dark,
    flexShrink: 1,
  },
  metaText: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12.5,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  followPill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  followPillActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  followPillText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    color: COLORS.dark,
  },
  followPillTextActive: {
    color: COLORS.primary,
  },
  menuBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeRow: {
    flexDirection: 'row',
    marginTop: 12,
  },
  typeBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: COLORS.primarySoft,
  },
  problemBadge: {
    backgroundColor: COLORS.accentSoft,
  },
  typeBadgeText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 11,
    color: COLORS.primary,
  },
  problemBadgeText: {
    color: COLORS.accent,
  },
  mediaWrap: {
    marginTop: 12,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: COLORS.surfaceMuted,
    position: 'relative',
  },
  singleImage: {
    width: '100%',
    height: 220,
  },
  slideCounter: {
    position: 'absolute',
    right: 10,
    top: 10,
    backgroundColor: 'rgba(28, 25, 23, 0.72)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  slideCounterText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 11,
    color: COLORS.surface,
  },
  title: {
    fontFamily: FONTS.displaySemiBold,
    fontSize: 18,
    lineHeight: 24,
    color: COLORS.dark,
    marginTop: 12,
  },
  body: {
    ...TYPOGRAPHY.body,
    color: COLORS.dark,
    marginTop: 6,
    lineHeight: 21,
  },
  readMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primarySoft,
  },
  readMoreText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    color: COLORS.primary,
  },
  outcomeBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  outcomeLabel: {
    fontFamily: FONTS.sansBold,
    fontSize: 10.5,
    letterSpacing: 0.7,
    color: COLORS.accent,
    marginBottom: 4,
  },
  outcomeText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.dark,
  },
  skillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  skillChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: COLORS.surfaceMuted,
  },
  skillChipText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    color: COLORS.dark,
  },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
    gap: 12,
  },
  footerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  footerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginLeft: 'auto',
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    height: 34,
    paddingHorizontal: 9,
    borderRadius: 10,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  actionPillActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  actionText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    lineHeight: 15,
    includeFontPadding: false,
    color: COLORS.dark,
    fontVariant: ['tabular-nums'],
  },
  actionTextActive: {
    color: COLORS.surface,
  },
  iconActionBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
