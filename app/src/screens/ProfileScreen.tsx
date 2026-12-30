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
import { Avatar, Button, Card, Tag } from '../components/UI';
import { CustomModal } from '../components/CustomModal';
import { NotificationPrefsModal } from '../components/NotificationPrefsModal';
import { PresenceBadge } from '../components/PresenceBadge';
import { ProfileSkeleton } from '../components/Skeleton';
import { api, uploadMultipart } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useMessagingStore } from '../store/messagingStore';
import { COLORS, FONTS, RADIUS, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { UserProfile } from '../types';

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

  const loadProfile = useCallback(async () => {
    if (!targetUserId) return;
    if (isOwn && me?.id === 'demo-user-1' && me.profile) {
      setProfile(me.profile);
      return;
    }
    try {
      const res = await api.get(isOwn ? '/profiles/me' : `/profiles/${targetUserId}`);
      setProfile(res.data.data);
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
    <ScrollView style={styles.container} contentContainerStyle={{ padding: SPACING.md, paddingBottom: 110 }}>
      <Card style={styles.heroCard}>
        <TouchableOpacity
          activeOpacity={isOwn ? 0.85 : 1}
          onPress={isOwn ? uploadAvatar : undefined}
          disabled={!isOwn || uploadingAvatar}
          style={{ position: 'relative' }}
        >
          <Avatar name={profile.fullName} uri={profile.avatarUrl} size={76} />
          {isOwn ? (
            <View style={styles.avatarEditBadge}>
              {uploadingAvatar ? (
                <ActivityIndicator size="small" color={COLORS.surface} />
              ) : (
                <Ionicons name="camera" size={13} color={COLORS.surface} />
              )}
            </View>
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
        {!isOwn ? (
          <View style={{ marginTop: 6 }}>
            <PresenceBadge
              isOnline={profile.isOnline}
              labelOnline="Active now"
              labelOffline="Inactive"
              size="md"
            />
          </View>
        ) : null}
        <Text style={styles.meta}>
          {profile.profession || 'Member'}
          {profile.city ? ` · ${profile.city}` : ''}
        </Text>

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

      {profile.bio ? (
        <Card>
          <Text style={styles.sectionTitle}>About</Text>
          <Text style={styles.bio}>{profile.bio}</Text>
        </Card>
      ) : null}

      {((profile.skills?.length ?? 0) > 0 || (profile.interests?.length ?? 0) > 0) && (
        <Card>
          {(profile.skills?.length ?? 0) > 0 && (
            <View style={{ marginBottom: (profile.interests?.length ?? 0) > 0 ? 12 : 0 }}>
              <Text style={styles.sectionTitle}>Skills</Text>
              <View style={styles.tagsWrap}>
                {(profile.skills || []).map((s) => (
                  <Tag key={s} label={s} />
                ))}
              </View>
            </View>
          )}
          {(profile.interests?.length ?? 0) > 0 && (
            <View>
              <Text style={styles.sectionTitle}>Interests</Text>
              <View style={styles.tagsWrap}>
                {(profile.interests || []).map((i) => (
                  <Tag key={i} label={i} active />
                ))}
              </View>
            </View>
          )}
        </Card>
      )}

      {isOwn ? (
        <>
          <Card style={styles.menuCard}>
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
              variant="dark"
              onPress={logout}
              style={{ marginBottom: SPACING.sm }}
            />
            <Button title="Delete account" variant="danger" onPress={deleteAccount} />
          </View>
        </>
      ) : (
        <View style={styles.actions}>
          <Button
            title="Message"
            icon="chatbubble-ellipses-outline"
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
            style={{ marginBottom: SPACING.sm }}
          />
          <Button
            title="Send Chiya Proposal"
            icon="cafe-outline"
            variant="soft"
            onPress={() =>
              navigation.navigate('CreateProposal', {
                recipientId: profile.id,
                recipientName: profile.fullName,
              })
            }
            style={{ marginBottom: SPACING.sm }}
          />
          <Button
            title={profile.isFollowing ? 'Unfollow' : 'Follow'}
            variant="outline"
            loading={followLoading}
            onPress={toggleFollow}
            style={{ marginBottom: SPACING.sm }}
          />
          <Button title="Block Member" variant="danger" onPress={blockUser} />
        </View>
      )}

      <CustomModal
        visible={modalMode !== null}
        title={modalMode === 'block' ? `Block ${profile.fullName}?` : 'Delete your account?'}
        message={
          modalMode === 'block'
            ? 'They will no longer appear in your feed or be able to send you Chiya Proposals.'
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
                      if (item.id !== me?.id) {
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
  heroCard: { alignItems: 'center', paddingVertical: 24 },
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
  nameRow: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  presencePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  presencePillActive: { backgroundColor: COLORS.successSoft },
  presencePillInactive: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  presenceDot: { width: 7, height: 7, borderRadius: 4 },
  presenceText: { fontFamily: FONTS.sansSemiBold, fontSize: 11.5 },
  name: { ...TYPOGRAPHY.h1, color: COLORS.dark },
  meta: { ...TYPOGRAPHY.body, color: COLORS.textSecondary, marginTop: 4, textAlign: 'center' },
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
  statNum: { ...TYPOGRAPHY.h2, color: COLORS.dark },
  statLabel: { fontFamily: FONTS.sansRegular, fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  statDivider: { width: 1, height: 28, backgroundColor: COLORS.border },
  sectionTitle: { fontFamily: FONTS.sansBold, fontSize: 13, color: COLORS.textSecondary, marginBottom: 8 },
  bio: { ...TYPOGRAPHY.body, color: COLORS.dark },
  tagsWrap: { flexDirection: 'row', flexWrap: 'wrap' },
  menuCard: { paddingVertical: 6, paddingHorizontal: 14 },
  menuRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  menuIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  menuLabel: { flex: 1, fontFamily: FONTS.sansSemiBold, fontSize: 14.5, color: COLORS.dark },
  menuDivider: { height: 1, backgroundColor: COLORS.border },
  actions: { marginTop: 4, marginBottom: SPACING.xl },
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
