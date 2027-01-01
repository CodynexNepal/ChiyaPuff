import React, { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { Avatar, Button, Card, Input } from '../components/UI';
import { CustomModal } from '../components/CustomModal';
import { NotificationPrefsModal } from '../components/NotificationPrefsModal';
import { ProfileSkeleton } from '../components/Skeleton';
import { api, uploadMultipart } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useMessagingStore } from '../store/messagingStore';
import { COLORS, FONTS, RADIUS, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { UserProfile } from '../types';

function formatPresenceText(isOnline?: boolean, lastSeenAt?: string | null): string {
  if (isOnline) return 'Active now';
  if (!lastSeenAt) return 'Offline';
  const diffMs = Date.now() - new Date(lastSeenAt).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 0) return 'Offline';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Active just now';
  if (mins < 60) return `Active ${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Active ${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `Active ${days}d ago`;
  return 'Offline';
}

export function ProfileScreen({
  route,
  navigation,
}: {
  route?: { params?: { userId?: string } };
  navigation: { navigate: (s: string, p?: Record<string, unknown>) => void; goBack: () => void };
}) {
  const me = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const targetUserId = route?.params?.userId || me?.id;
  const isOwn = targetUserId === me?.id;

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [modalMode, setModalMode] = useState<'block' | 'delete' | null>(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [followLoading, setFollowLoading] = useState(false);
  const [chatLoading, setChatLoading] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarNotice, setAvatarNotice] = useState<{
    title: string;
    message: string;
    destructive?: boolean;
  } | null>(null);
  const [prefsVisible, setPrefsVisible] = useState(false);
  const openDirectChat = useMessagingStore((s) => s.openDirectChat);
  const [followListType, setFollowListType] = useState<'followers' | 'following' | null>(null);
  const [followListLoading, setFollowListLoading] = useState(false);
  const [followListItems, setFollowListItems] = useState<
    Array<{ id: string; fullName: string; profession?: string | null }>
  >([]);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editGoal, setEditGoal] = useState('');
  const [editAvailability, setEditAvailability] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editOffered, setEditOffered] = useState('');
  const [editWanted, setEditWanted] = useState('');
  const [reputation, setReputation] = useState<{
    summary: { meetupsKept: number; helpConfirmed: number; projectsShipped: number };
    evidence: Array<{ id: string; type: string; evidence: string }>;
  } | null>(null);
  const [analytics, setAnalytics] = useState<{
    profileViews7d: number;
    profileViews30d: number;
    uniqueViewers7d: number;
    contentImpressions7d: number;
    contentImpressions30d: number;
    engagementRatePct: number;
    recentViewers: Array<{
      id: string;
      fullName: string;
      avatarUrl: string | null;
      profession: string | null;
      viewedAt: string;
    }>;
  } | null>(null);
  const [viewersModalOpen, setViewersModalOpen] = useState(false);

  const loadProfile = useCallback(async () => {
    if (!targetUserId) return;
    if (isOwn && me?.id === 'demo-user-1' && me.profile) {
      setProfile(me.profile);
      return;
    }
    try {
      const res = await api.get(isOwn ? '/profiles/me' : `/profiles/${targetUserId}`);
      setProfile(res.data.data);
      const repRes = await api.get(`/reputation/${res.data.data.id}`).catch(() => null);
      if (repRes?.data?.data) {
        setReputation(repRes.data.data);
      }
      if (isOwn) {
        const analyticsRes = await api.get('/profiles/me/analytics').catch(() => null);
        if (analyticsRes?.data?.data) {
          setAnalytics(analyticsRes.data.data);
        }
      }
    } catch {
      if (isOwn && me?.profile) setProfile(me.profile);
    }
  }, [targetUserId, isOwn, me]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  useFocusEffect(
    useCallback(() => {
      void loadProfile();
    }, [loadProfile]),
  );

  const toggleFollow = async () => {
    if (!profile || followLoading) return;
    setFollowLoading(true);
    try {
      if (profile.isFollowing) {
        await api.delete(`/follows/${profile.id}`);
      } else {
        await api.post(`/follows/${profile.id}`);
      }
      await loadProfile();
    } catch {
      // ignore transient error
    } finally {
      setFollowLoading(false);
    }
  };

  const openFollowList = async (type: 'followers' | 'following') => {
    if (!profile) return;
    setFollowListType(type);
    setFollowListLoading(true);
    setFollowListItems([]);
    try {
      const res = await api.get(`/follows/${profile.id}/${type}`);
      const rows = (res.data?.data || []) as Array<{
        follower?: { id: string; profile?: { fullName?: string; profession?: string | null } };
        following?: { id: string; profile?: { fullName?: string; profession?: string | null } };
      }>;
      const mapped = rows
        .map((r) => (type === 'followers' ? r.follower : r.following))
        .filter((u): u is NonNullable<typeof u> => Boolean(u?.id))
        .map((u) => ({
          id: u.id,
          fullName: u.profile?.fullName || 'Member',
          profession: u.profile?.profession ?? null,
        }));
      setFollowListItems(mapped);
    } catch {
      setFollowListItems([]);
    } finally {
      setFollowListLoading(false);
    }
  };

  const blockUser = () => {
    if (!profile) return;
    setModalMode('block');
  };

  const deleteAccount = () => {
    setModalMode('delete');
  };

  const handleConfirmModal = async () => {
    setModalLoading(true);
    try {
      if (modalMode === 'block' && profile) {
        await api.post(`/users/me/blocks/${profile.id}`);
        setModalMode(null);
        navigation.goBack();
      } else if (modalMode === 'delete') {
        await api.delete('/users/me');
        setModalMode(null);
        await logout();
      }
    } finally {
      setModalLoading(false);
    }
  };

  const uploadAvatar = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== 'granted') {
      setAvatarNotice({
        title: 'Permission needed',
        message: 'Allow photo library access to update your profile picture.',
      });
      return;
    }

    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (res.canceled || !res.assets[0]) return;

    const asset = res.assets[0];
    const normalizedMime =
      asset.mimeType === 'image/jpg' ? 'image/jpeg' : asset.mimeType || 'image/jpeg';
    const formData = new FormData();
    formData.append('file', {
      uri: asset.uri,
      name: asset.fileName || `avatar_${Date.now()}.jpg`,
      type: normalizedMime,
    } as unknown as Blob);

    setUploadingAvatar(true);
    try {
      const uploaded = await uploadMultipart('/uploads/image', formData);
      await api.put('/profiles/me', { avatarUrl: uploaded.url });
      setProfile((prev) => (prev ? { ...prev, avatarUrl: uploaded.url } : prev));
      await loadProfile();
      setAvatarNotice({
        title: 'Profile Updated',
        message: 'Your profile photo has been updated.',
      });
    } catch (err: unknown) {
      const errObj = err as { response?: { data?: { message?: string } }; message?: string };
      const msg = errObj?.response?.data?.message || errObj?.message;
      setAvatarNotice({
        title: 'Update Failed',
        message: msg || 'Could not update your profile photo right now.',
        destructive: true,
      });
    } finally {
      setUploadingAvatar(false);
    }
  };

  if (!profile) {
    return (
      <ScrollView style={styles.container}>
        <ProfileSkeleton />
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.centeredContent}>
      <Card style={styles.heroCard}>
        <TouchableOpacity
          activeOpacity={isOwn ? 0.85 : 1}
          onPress={isOwn ? uploadAvatar : undefined}
          disabled={!isOwn || uploadingAvatar}
          style={styles.avatarWrap}
        >
          <Avatar name={profile.fullName} uri={profile.avatarUrl} size={84} />
          {reputation &&
      (reputation.summary.meetupsKept > 0 ||
        reputation.summary.helpConfirmed > 0 ||
        reputation.summary.projectsShipped > 0) ? (
        <Card style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Verified Evidence</Text>
          <Text style={styles.bio}>
            {reputation.summary.meetupsKept} meetups kept · {reputation.summary.helpConfirmed}{' '}
            help confirmed · {reputation.summary.projectsShipped} projects shipped
          </Text>
          {reputation.evidence.slice(0, 3).map((ev) => (
            <Text key={ev.id} style={[styles.verifyText, { color: COLORS.textSecondary, marginTop: 6 }]}>
              • {ev.evidence}
            </Text>
          ))}
        </Card>
      ) : null}

      {isOwn && analytics ? (
        <Card style={styles.sectionCard}>
          <View style={styles.analyticsHeaderRow}>
            <Text style={styles.sectionTitle}>Reach &amp; Profile Views (7d)</Text>
            {analytics.recentViewers.length > 0 ? (
              <TouchableOpacity onPress={() => setViewersModalOpen(true)} hitSlop={8}>
                <Text style={styles.analyticsLink}>See viewers</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <View style={styles.analyticsGrid}>
            <TouchableOpacity
              style={styles.analyticsCell}
              activeOpacity={analytics.recentViewers.length > 0 ? 0.75 : 1}
              onPress={() => {
                if (analytics.recentViewers.length > 0) setViewersModalOpen(true);
              }}
            >
              <Text style={styles.statNum}>{analytics.profileViews7d}</Text>
              <Text style={styles.statLabel}>Profile views</Text>
            </TouchableOpacity>
            <View style={styles.statDivider} />
            <View style={styles.analyticsCell}>
              <Text style={styles.statNum}>{analytics.contentImpressions7d}</Text>
              <Text style={styles.statLabel}>Impressions</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.analyticsCell}>
              <Text style={styles.statNum}>{analytics.engagementRatePct}%</Text>
              <Text style={styles.statLabel}>Engagement</Text>
            </View>
          </View>
        </Card>
      ) : null}

      {isOwn ? (
            <View style={styles.avatarEditBadge}>
              {uploadingAvatar ? (
                <ActivityIndicator size="small" color={COLORS.surface} />
              ) : (
                <Ionicons name="camera" size={13} color={COLORS.surface} />
              )}
            </View>
          ) : profile.isOnline ? (
            <View style={styles.avatarOnlineDot} />
          ) : null}
        </TouchableOpacity>

        <View style={styles.nameRow}>
          <Text style={styles.name}>{profile.fullName}</Text>
          {profile.isVerifiedProfile ? (
            <Ionicons
              name="checkmark-circle"
              size={18}
              color={COLORS.success}
              style={{ marginLeft: 6 }}
            />
          ) : null}
        </View>

        <Text style={styles.meta}>
          {profile.profession || 'Builder & Member'}
          {profile.city ? ` · ${profile.city}` : ''}
        </Text>

        {(profile.verificationChecks?.length ?? 0) > 0 ? (
          <View style={styles.verifyRow}>
            <Ionicons name="shield-checkmark-outline" size={13} color={COLORS.success} />
            <Text style={styles.verifyText}>
              {profile.verificationChecks!.join(' · ')}
            </Text>
          </View>
        ) : null}

        {!isOwn ? (
          <View
            style={[
              styles.presenceChip,
              profile.isOnline ? styles.presenceChipOnline : styles.presenceChipOffline,
            ]}
          >
            <View
              style={[
                styles.presenceDot,
                { backgroundColor: profile.isOnline ? COLORS.online : COLORS.textSecondary },
              ]}
            />
            <Text
              style={[
                styles.presenceChipText,
                { color: profile.isOnline ? COLORS.online : COLORS.textSecondary },
              ]}
            >
              {formatPresenceText(profile.isOnline, profile.lastSeenAt)}
            </Text>
          </View>
        ) : null}

        <View style={styles.statsBar}>
          <View style={styles.statBox}>
            <Text style={styles.statNum}>{profile.completedGuffsCount}</Text>
            <Text style={styles.statLabel}>Guffs</Text>
          </View>
          <View style={styles.statDivider} />
          <TouchableOpacity
            style={styles.statBox}
            onPress={() => openFollowList('followers')}
            activeOpacity={0.75}
          >
            <Text style={styles.statNum}>{profile.followersCount ?? 0}</Text>
            <Text style={styles.statLabel}>Followers</Text>
          </TouchableOpacity>
          <View style={styles.statDivider} />
          <TouchableOpacity
            style={styles.statBox}
            onPress={() => openFollowList('following')}
            activeOpacity={0.75}
          >
            <Text style={styles.statNum}>{profile.followingCount ?? 0}</Text>
            <Text style={styles.statLabel}>Following</Text>
          </TouchableOpacity>
        </View>
      </Card>

      {!isOwn ? (
        <View style={styles.memberActionBar}>
          <Button
            title="Ask for Tea"
            onPress={() =>
              navigation.navigate('CreateProposal', {
                recipientId: profile.id,
                recipientName: profile.fullName,
              })
            }
            style={styles.primaryActionBtn}
          />
          <Button
            title="Message"
            icon="chatbubble-ellipses-outline"
            variant="soft"
            loading={chatLoading}
            onPress={async () => {
              if (chatLoading) return;
              setChatLoading(true);
              try {
                const conversationId = await openDirectChat(profile.id);
                if (conversationId) {
                  navigation.navigate('ChatThread', {
                    conversationId,
                    title: profile.fullName,
                  });
                }
              } catch {
                // Handled gracefully
              } finally {
                setChatLoading(false);
              }
            }}
            style={styles.secondaryActionBtn}
          />
          <TouchableOpacity
            style={[styles.followIconBtn, profile.isFollowing && styles.followIconBtnActive]}
            onPress={toggleFollow}
            disabled={followLoading}
            activeOpacity={0.8}
            accessibilityLabel={profile.isFollowing ? 'Unfollow' : 'Follow'}
          >
            {followLoading ? (
              <ActivityIndicator
                size="small"
                color={profile.isFollowing ? COLORS.primary : COLORS.dark}
              />
            ) : (
              <Ionicons
                name={profile.isFollowing ? 'checkmark' : 'person-add-outline'}
                size={19}
                color={profile.isFollowing ? COLORS.primary : COLORS.dark}
              />
            )}
          </TouchableOpacity>
        </View>
      ) : null}

      {profile.bio || profile.currentGoal || profile.availability ? (
        <Card style={styles.sectionCard}>
          {profile.currentGoal ? (
            <View style={{ marginBottom: profile.bio || profile.availability ? 12 : 0 }}>
              <Text style={styles.sectionTitle}>Current Goal</Text>
              <Text style={styles.bio}>{profile.currentGoal}</Text>
            </View>
          ) : null}
          {profile.availability ? (
            <View style={{ marginBottom: profile.bio ? 12 : 0 }}>
              <Text style={styles.sectionTitle}>Availability</Text>
              <Text style={styles.bio}>{profile.availability}</Text>
            </View>
          ) : null}
          {profile.bio ? (
            <View>
              <Text style={styles.sectionTitle}>About</Text>
              <Text style={styles.bio}>{profile.bio}</Text>
            </View>
          ) : null}
        </Card>
      ) : null}

      {((profile.skills?.length ?? 0) > 0 ||
        (profile.skillsWanted?.length ?? 0) > 0 ||
        (profile.interests?.length ?? 0) > 0) && (
        <Card style={styles.sectionCard}>
          {(profile.skills?.length ?? 0) > 0 && (
            <View
              style={{
                marginBottom:
                  (profile.skillsWanted?.length ?? 0) > 0 || (profile.interests?.length ?? 0) > 0
                    ? 16
                    : 0,
              }}
            >
              <Text style={styles.sectionTitle}>Skills Offered</Text>
              <View style={styles.tagsWrap}>
                {(profile.skills || []).map((s) => (
                  <View key={s} style={styles.skillChip}>
                    <Text style={styles.skillChipText}>{s}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}
          {(profile.skillsWanted?.length ?? 0) > 0 && (
            <View style={{ marginBottom: (profile.interests?.length ?? 0) > 0 ? 16 : 0 }}>
              <Text style={styles.sectionTitle}>Skills Wanted</Text>
              <View style={styles.tagsWrap}>
                {(profile.skillsWanted || []).map((s) => (
                  <View key={`w-${s}`} style={styles.wantedChip}>
                    <Text style={styles.wantedChipText}>{s}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}
          {(profile.interests?.length ?? 0) > 0 && (
            <View>
              <Text style={styles.sectionTitle}>Interests</Text>
              <View style={styles.tagsWrap}>
                {(profile.interests || []).map((i) => (
                  <View key={i} style={styles.interestChip}>
                    <Text style={styles.interestChipText}>{i}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}
        </Card>
      )}

      {reputation &&
      (reputation.summary.meetupsKept > 0 ||
        reputation.summary.helpConfirmed > 0 ||
        reputation.summary.projectsShipped > 0) ? (
        <Card style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Verified Evidence</Text>
          <Text style={styles.bio}>
            {reputation.summary.meetupsKept} meetups kept · {reputation.summary.helpConfirmed}{' '}
            help confirmed · {reputation.summary.projectsShipped} projects shipped
          </Text>
          {reputation.evidence.slice(0, 3).map((ev) => (
            <Text key={ev.id} style={[styles.verifyText, { color: COLORS.textSecondary, marginTop: 6 }]}>
              • {ev.evidence}
            </Text>
          ))}
        </Card>
      ) : null}

      {isOwn && analytics ? (
        <Card style={styles.sectionCard}>
          <View style={styles.analyticsHeaderRow}>
            <Text style={styles.sectionTitle}>Reach &amp; Profile Views (7d)</Text>
            {analytics.recentViewers.length > 0 ? (
              <TouchableOpacity onPress={() => setViewersModalOpen(true)} hitSlop={8}>
                <Text style={styles.analyticsLink}>See viewers</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <View style={styles.analyticsGrid}>
            <TouchableOpacity
              style={styles.analyticsCell}
              activeOpacity={analytics.recentViewers.length > 0 ? 0.75 : 1}
              onPress={() => {
                if (analytics.recentViewers.length > 0) setViewersModalOpen(true);
              }}
            >
              <Text style={styles.statNum}>{analytics.profileViews7d}</Text>
              <Text style={styles.statLabel}>Profile views</Text>
            </TouchableOpacity>
            <View style={styles.statDivider} />
            <View style={styles.analyticsCell}>
              <Text style={styles.statNum}>{analytics.contentImpressions7d}</Text>
              <Text style={styles.statLabel}>Impressions</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.analyticsCell}>
              <Text style={styles.statNum}>{analytics.engagementRatePct}%</Text>
              <Text style={styles.statLabel}>Engagement</Text>
            </View>
          </View>
        </Card>
      ) : null}

      {isOwn ? (
        <>
          <Card style={styles.menuCard}>
            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => {
                setEditBio(profile.bio || '');
                setEditGoal(profile.currentGoal || '');
                setEditAvailability(profile.availability || '');
                setEditOffered((profile.skillsOffered ?? profile.skills ?? []).join(', '));
                setEditWanted((profile.skillsWanted ?? []).join(', '));
                setEditModalOpen(true);
              }}
            >
              <View style={styles.menuIcon}>
                <Ionicons name="create-outline" size={18} color={COLORS.primary} />
              </View>
              <Text style={styles.menuLabel}>Edit Profile &amp; Goal</Text>
              <Ionicons name="chevron-forward" size={18} color={COLORS.textSecondary} />
            </TouchableOpacity>
            <View style={styles.menuDivider} />
            <TouchableOpacity
              style={styles.menuRow}
              onPress={uploadAvatar}
              disabled={uploadingAvatar}
            >
              <View style={styles.menuIcon}>
                <Ionicons name="camera-outline" size={18} color={COLORS.primary} />
              </View>
              <Text style={styles.menuLabel}>
                {uploadingAvatar ? 'Updating Profile Photo...' : 'Update Profile Photo'}
              </Text>
              {uploadingAvatar ? (
                <ActivityIndicator size="small" color={COLORS.primary} />
              ) : (
                <Ionicons name="chevron-forward" size={18} color={COLORS.textSecondary} />
              )}
            </TouchableOpacity>
            <View style={styles.menuDivider} />
            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => navigation.navigate('Problems')}
            >
              <View style={styles.menuIcon}>
                <Ionicons name="bulb-outline" size={18} color={COLORS.primary} />
              </View>
              <Text style={styles.menuLabel}>Problem of the Day</Text>
              <Ionicons name="chevron-forward" size={18} color={COLORS.textSecondary} />
            </TouchableOpacity>
            <View style={styles.menuDivider} />
            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => navigation.navigate('Rooms')}
            >
              <View style={styles.menuIcon}>
                <Ionicons name="construct-outline" size={18} color={COLORS.primary} />
              </View>
              <Text style={styles.menuLabel}>Build Together Rooms</Text>
              <Ionicons name="chevron-forward" size={18} color={COLORS.textSecondary} />
            </TouchableOpacity>
            <View style={styles.menuDivider} />
            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => navigation.navigate('Circles')}
            >
              <View style={styles.menuIcon}>
                <Ionicons name="people-circle-outline" size={18} color={COLORS.primary} />
              </View>
              <Text style={styles.menuLabel}>Tea Circles</Text>
              <Ionicons name="chevron-forward" size={18} color={COLORS.textSecondary} />
            </TouchableOpacity>
            <View style={styles.menuDivider} />
            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => navigation.navigate('Analytics')}
            >
              <View style={styles.menuIcon}>
                <Ionicons name="bar-chart-outline" size={18} color={COLORS.primary} />
              </View>
              <Text style={styles.menuLabel}>Creator &amp; Impact Analytics</Text>
              <Ionicons name="chevron-forward" size={18} color={COLORS.textSecondary} />
            </TouchableOpacity>
            <View style={styles.menuDivider} />
            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => navigation.navigate('Notifications')}
            >
              <View style={styles.menuIcon}>
                <Ionicons name="notifications-outline" size={18} color={COLORS.primary} />
              </View>
              <Text style={styles.menuLabel}>Notifications &amp; Alerts</Text>
              <Ionicons name="chevron-forward" size={18} color={COLORS.textSecondary} />
            </TouchableOpacity>
            <View style={styles.menuDivider} />
            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => setPrefsVisible(true)}
            >
              <View style={styles.menuIcon}>
                <Ionicons name="options-outline" size={18} color={COLORS.primary} />
              </View>
              <Text style={styles.menuLabel}>Notification Settings</Text>
              <Ionicons name="chevron-forward" size={18} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </Card>

          <View style={styles.actions}>
            <Button
              title="Sign out"
              icon="log-out-outline"
              variant="outline"
              onPress={logout}
              style={styles.signOutBtn}
            />
            <TouchableOpacity
              onPress={deleteAccount}
              activeOpacity={0.75}
              style={styles.blockLinkWrap}
            >
              <Text style={styles.blockLinkText}>Delete account</Text>
            </TouchableOpacity>
          </View>
        </>
      ) : (
        <TouchableOpacity
          onPress={blockUser}
          activeOpacity={0.75}
          style={styles.blockLinkWrap}
        >
          <Text style={styles.blockLinkText}>Block this member</Text>
        </TouchableOpacity>
      )}
      </View>

      <CustomModal
        visible={modalMode !== null}
        title={modalMode === 'block' ? `Block ${profile.fullName}?` : 'Delete your account?'}
        message={
          modalMode === 'block'
            ? 'They will no longer appear in your feed or be able to send you Tea Proposals.'
            : 'This permanently deactivates your account and anonymizes your profile.'
        }
        icon={modalMode === 'block' ? 'ban-outline' : 'trash-outline'}
        confirmText={modalMode === 'block' ? 'Block' : 'Delete'}
        destructive
        loading={modalLoading}
        onConfirm={handleConfirmModal}
        onClose={() => setModalMode(null)}
      />

      <NotificationPrefsModal
        visible={prefsVisible}
        onClose={() => setPrefsVisible(false)}
      />

      <Modal
        visible={viewersModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setViewersModalOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setViewersModalOpen(false)}>
          <Pressable style={styles.followModalCard} onPress={() => undefined}>
            <View style={styles.followModalHeader}>
              <Text style={styles.followModalTitle}>Recent Profile Viewers</Text>
              <TouchableOpacity onPress={() => setViewersModalOpen(false)}>
                <Ionicons name="close" size={22} color={COLORS.dark} />
              </TouchableOpacity>
            </View>
            <FlatList
              data={analytics?.recentViewers ?? []}
              keyExtractor={(item) => item.id}
              style={{ maxHeight: 340 }}
              ListEmptyComponent={
                <View style={styles.followModalEmpty}>
                  <Text style={styles.followEmptyText}>No recent profile views yet.</Text>
                </View>
              }
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.followRow}
                  onPress={() => {
                    setViewersModalOpen(false);
                    navigation.navigate('UserProfile', { userId: item.id });
                  }}
                >
                  <Avatar name={item.fullName} uri={item.avatarUrl} size={38} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.followRowName}>{item.fullName}</Text>
                    <Text style={styles.followRowMeta}>
                      {item.profession || 'Builder'} ·{' '}
                      {new Date(item.viewedAt).toLocaleDateString([], {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={COLORS.textSecondary} />
                </TouchableOpacity>
              )}
            />
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={editModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setEditModalOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setEditModalOpen(false)}>
          <Pressable style={styles.followModalCard} onPress={() => undefined}>
            <View style={styles.followModalHeader}>
              <Text style={styles.followModalTitle}>Edit Profile</Text>
              <TouchableOpacity onPress={() => setEditModalOpen(false)}>
                <Ionicons name="close" size={22} color={COLORS.dark} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 420, marginTop: 12 }}>
              <Input
                label="Current Goal"
                value={editGoal}
                onChangeText={setEditGoal}
                placeholder="What are you trying to build or solve?"
              />
              <Input
                label="Availability"
                value={editAvailability}
                onChangeText={setEditAvailability}
                placeholder="e.g. Weekday mornings, Sat 2-5pm"
              />
              <Input
                label="About"
                value={editBio}
                onChangeText={setEditBio}
                multiline
              />
              <Input
                label="Skills Offered (comma separated)"
                value={editOffered}
                onChangeText={setEditOffered}
              />
              <Input
                label="Skills Wanted (comma separated)"
                value={editWanted}
                onChangeText={setEditWanted}
              />
            </ScrollView>
            <Button
              title="Save Changes"
              loading={editSaving}
              onPress={async () => {
                setEditSaving(true);
                try {
                  const split = (v: string) =>
                    v
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean);
                  await api.put('/profiles/me', {
                    currentGoal: editGoal.trim(),
                    availability: editAvailability.trim(),
                    bio: editBio.trim(),
                    skillsOffered: split(editOffered),
                    skillsWanted: split(editWanted),
                  });
                  await loadProfile();
                  setEditModalOpen(false);
                } finally {
                  setEditSaving(false);
                }
              }}
              style={{ marginTop: 10 }}
            />
          </Pressable>
        </Pressable>
      </Modal>

      <CustomModal
        visible={avatarNotice !== null}
        title={avatarNotice?.title || ''}
        message={avatarNotice?.message || ''}
        icon={avatarNotice?.destructive ? 'alert-circle-outline' : 'checkmark-circle-outline'}
        confirmText="Okay"
        cancelText={null}
        destructive={avatarNotice?.destructive}
        onConfirm={() => setAvatarNotice(null)}
        onClose={() => setAvatarNotice(null)}
      />

      <Modal
        visible={followListType !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setFollowListType(null)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setFollowListType(null)}>
          <Pressable style={styles.followModalCard} onPress={() => undefined}>
            <View style={styles.followModalHeader}>
              <Text style={styles.followModalTitle}>
                {followListType === 'followers' ? 'Followers' : 'Following'}
              </Text>
              <TouchableOpacity onPress={() => setFollowListType(null)}>
                <Ionicons name="close" size={22} color={COLORS.dark} />
              </TouchableOpacity>
            </View>

            {followListLoading ? (
              <View style={styles.followModalEmpty}>
                <ActivityIndicator color={COLORS.primary} />
              </View>
            ) : (
              <FlatList
                data={followListItems}
                keyExtractor={(item) => item.id}
                style={{ maxHeight: 340 }}
                ListEmptyComponent={
                  <View style={styles.followModalEmpty}>
                    <Text style={styles.followEmptyText}>
                      {followListType === 'followers'
                        ? 'No followers yet.'
                        : 'Not following anyone yet.'}
                    </Text>
                  </View>
                }
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={styles.followRow}
                    onPress={() => {
                      setFollowListType(null);
                      if (item.id === me?.id) {
                        navigation.navigate('Main', { screen: 'Profile' });
                      } else {
                        navigation.navigate('UserProfile', { userId: item.id });
                      }
                    }}
                  >
                    <Avatar name={item.fullName} size={38} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.followRowName}>{item.fullName}</Text>
                      {item.profession ? (
                        <Text style={styles.followRowMeta}>{item.profession}</Text>
                      ) : null}
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={COLORS.textSecondary} />
                  </TouchableOpacity>
                )}
              />
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  scrollContent: {
    padding: 16,
    paddingBottom: 110,
  },
  centeredContent: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    gap: 12,
  },
  heroCard: {
    alignItems: 'center',
    padding: 24,
    marginBottom: 0,
    borderRadius: 20,
  },
  avatarWrap: {
    position: 'relative',
  },
  avatarOnlineDot: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: COLORS.online,
    borderWidth: 2.5,
    borderColor: COLORS.surface,
  },
  avatarEditBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: COLORS.primary,
    borderWidth: 2,
    borderColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', marginTop: 14 },
  name: { ...TYPOGRAPHY.h1, color: COLORS.dark },
  meta: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
    marginTop: 4,
    textAlign: 'center',
  },
  verifyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 6,
  },
  verifyText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    color: COLORS.success,
  },
  wantedChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: COLORS.accentSoft,
  },
  wantedChipText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    color: COLORS.accent,
  },
  analyticsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  analyticsLink: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12.5,
    color: COLORS.primary,
  },
  analyticsGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 6,
  },
  analyticsCell: {
    flex: 1,
    alignItems: 'center',
  },
  presenceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  presenceChipOnline: {
    backgroundColor: COLORS.onlineSoft,
  },
  presenceChipOffline: {
    backgroundColor: COLORS.surfaceMuted,
  },
  presenceDot: { width: 7, height: 7, borderRadius: 3.5 },
  presenceChipText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    lineHeight: 15,
  },
  statsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  statBox: { flex: 1, alignItems: 'center' },
  statNum: {
    ...TYPOGRAPHY.h2,
    color: COLORS.dark,
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  statDivider: { width: 1, height: 28, backgroundColor: COLORS.border },
  memberActionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  primaryActionBtn: {
    flex: 1.35,
    minHeight: 46,
    borderRadius: 14,
  },
  secondaryActionBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 14,
  },
  followIconBtn: {
    width: 46,
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  followIconBtnActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  sectionCard: {
    padding: 20,
    marginBottom: 0,
    borderRadius: 18,
  },
  sectionTitle: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    color: COLORS.textSecondary,
    marginBottom: 10,
  },
  bio: {
    ...TYPOGRAPHY.body,
    color: COLORS.dark,
    lineHeight: 22,
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  skillChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: COLORS.surfaceMuted,
  },
  skillChipText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    color: COLORS.dark,
  },
  interestChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: COLORS.primarySoft,
  },
  interestChipText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    color: COLORS.primary,
  },
  blockLinkWrap: {
    alignItems: 'center',
    paddingVertical: 12,
    marginTop: 4,
  },
  blockLinkText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    color: COLORS.error,
  },
  menuCard: {
    paddingVertical: 6,
    paddingHorizontal: 16,
    marginBottom: 0,
    borderRadius: 18,
  },
  menuRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14 },
  menuIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  menuLabel: { flex: 1, fontFamily: FONTS.sansSemiBold, fontSize: 14.5, color: COLORS.dark },
  menuDivider: { height: 1, backgroundColor: COLORS.surfaceMuted },
  actions: { marginTop: 4, marginBottom: SPACING.lg },
  signOutBtn: { minHeight: 48, borderRadius: 14 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(16, 16, 16, 0.48)',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  followModalCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
  },
  followModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  followModalTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.dark,
  },
  followModalEmpty: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  followEmptyText: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
  },
  followRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  followRowName: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 14,
    color: COLORS.dark,
  },
  followRowMeta: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
});
