import React, { useCallback, useEffect, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CustomModal } from '../components/CustomModal';
import { Button, EmptyState, Input } from '../components/UI';
import { CardListSkeleton } from '../components/Skeleton';
import { api } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { COLORS, FONTS, SHADOWS, SPACING, TYPOGRAPHY } from '../theme/tokens';

interface BuildRoomItem {
  id: string;
  ownerId: string;
  title: string;
  goal: string;
  status: 'ACTIVE' | 'SHIPPED' | 'ARCHIVED';
  members: Array<{
    userId: string;
    role: 'OWNER' | 'MEMBER';
    roleLabel?: string | null;
    user: { id: string; profile?: { fullName?: string } | null };
  }>;
  tasks: Array<{ id: string; title: string; isDone: boolean }>;
  updates: Array<{
    id: string;
    authorId?: string;
    content: string;
    createdAt: string;
    author: { id?: string; profile?: { fullName?: string } | null };
  }>;
}

export function RoomsScreen({
  navigation,
}: {
  navigation?: { navigate: (s: string, p?: Record<string, unknown>) => void };
}) {
  const me = useAuthStore((s) => s.user);
  const [rooms, setRooms] = useState<BuildRoomItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [goal, setGoal] = useState('');
  const [saving, setSaving] = useState(false);
  const [taskDrafts, setTaskDrafts] = useState<Record<string, string>>({});
  const [updateDrafts, setUpdateDrafts] = useState<Record<string, string>>({});
  const [errorModal, setErrorModal] = useState<string | null>(null);
  const [inviteRoom, setInviteRoom] = useState<BuildRoomItem | null>(null);
  const [candidates, setCandidates] = useState<
    Array<{ id: string; fullName: string; profession?: string | null }>
  >([]);
  const [inviteSearch, setInviteSearch] = useState('');
  const [invitingUserId, setInvitingUserId] = useState<string | null>(null);

  const openMemberProfile = (targetId?: string) => {
    if (!navigation || !targetId) return;
    if (targetId === me?.id) {
      navigation.navigate('Main', { screen: 'Profile' });
    } else {
      navigation.navigate('UserProfile', { userId: targetId });
    }
  };

  const loadRooms = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await api.get('/rooms');
      setRooms(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch {
      setRooms([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadRooms();
  }, [loadRooms]);

  const handleCreate = async () => {
    if (!title.trim() || !goal.trim()) {
      setErrorModal('Please enter a room title and shared goal.');
      return;
    }
    if (saving) return;
    setSaving(true);
    try {
      await api.post('/rooms', { title: title.trim(), goal: goal.trim() });
      setTitle('');
      setGoal('');
      setCreateOpen(false);
      await loadRooms(true);
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      const apiMsg = (err as { response?: { data?: { error?: { message?: string } } } })
        ?.response?.data?.error?.message;
      setCreateOpen(false);
      setErrorModal(
        status === 404
          ? 'Build Together Rooms are not live on the server yet. Deploy the updated backend first.'
          : apiMsg || `Could not create room right now${status ? ` (${status})` : ''}. Please try again.`,
      );
    } finally {
      setSaving(false);
    }
  };

  const toggleTask = async (roomId: string, taskId: string, isDone: boolean) => {
    setRooms((curr) =>
      curr.map((r) =>
        r.id === roomId
          ? { ...r, tasks: r.tasks.map((t) => (t.id === taskId ? { ...t, isDone } : t)) }
          : r,
      ),
    );
    try {
      await api.patch(`/rooms/${roomId}/tasks/${taskId}`, { isDone });
    } catch {
      await loadRooms(true);
    }
  };

  const addTask = async (roomId: string) => {
    const text = (taskDrafts[roomId] || '').trim();
    if (!text) return;
    try {
      await api.post(`/rooms/${roomId}/tasks`, { title: text });
      setTaskDrafts((p) => ({ ...p, [roomId]: '' }));
      await loadRooms(true);
    } catch {
      setErrorModal('Could not add task right now.');
    }
  };

  const addUpdate = async (roomId: string) => {
    const text = (updateDrafts[roomId] || '').trim();
    if (!text) return;
    try {
      await api.post(`/rooms/${roomId}/updates`, { content: text });
      setUpdateDrafts((p) => ({ ...p, [roomId]: '' }));
      await loadRooms(true);
    } catch {
      setErrorModal('Could not post update right now.');
    }
  };

  const markShipped = async (roomId: string) => {
    try {
      await api.post(`/rooms/${roomId}/ship`);
      await loadRooms(true);
    } catch {
      setErrorModal('Could not mark project shipped right now.');
    }
  };

  const openInviteModal = async (room: BuildRoomItem) => {
    setInviteRoom(room);
    setInviteSearch('');
    try {
      const res = await api.get('/discover', { params: { limit: 25 } });
      const raw = res.data?.data;
      const list = Array.isArray(raw) ? raw : Array.isArray(raw?.items) ? raw.items : [];
      const existingIds = new Set(room.members.map((m) => m.userId));
      setCandidates(
        list
          .filter((u: { id: string }) => !existingIds.has(u.id))
          .map((u: { id: string; fullName?: string; profession?: string | null }) => ({
            id: u.id,
            fullName: u.fullName || 'Member',
            profession: u.profession ?? null,
          })),
      );
    } catch {
      setCandidates([]);
    }
  };

  const inviteMember = async (userId: string) => {
    if (!inviteRoom || invitingUserId) return;
    setInvitingUserId(userId);
    try {
      await api.post(`/rooms/${inviteRoom.id}/members`, {
        userId,
        roleLabel: 'Builder',
      });
      setCandidates((prev) => prev.filter((c) => c.id !== userId));
      await loadRooms(true);
    } catch {
      setErrorModal('Could not invite member right now.');
    } finally {
      setInvitingUserId(null);
    }
  };

  const leaveOrRemoveMember = async (roomId: string, memberId: string) => {
    try {
      await api.delete(`/rooms/${roomId}/members/${memberId}`);
      await loadRooms(true);
    } catch {
      setErrorModal('Could not update room membership right now.');
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerInner}>
          <View style={{ flex: 1 }}>
            <Text style={styles.kicker}>EXECUTION</Text>
            <Text style={styles.pageTitle}>Build Together Rooms</Text>
          </View>
          <TouchableOpacity
            onPress={() => setCreateOpen(true)}
            style={styles.newBtn}
            activeOpacity={0.85}
          >
            <Ionicons name="add" size={16} color={COLORS.surface} />
            <Text style={styles.newBtnText}>New Room</Text>
          </TouchableOpacity>
        </View>
      </View>

      <FlatList
        data={rooms}
        keyExtractor={(r) => r.id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadRooms(true)} />}
        ListEmptyComponent={
          loading ? (
            <View style={styles.centered}>
              <CardListSkeleton count={2} />
            </View>
          ) : (
            <View style={styles.centered}>
              <EmptyState
                icon="construct-outline"
                title="No Build Together rooms yet"
                subtitle="Start a room after a Tea meetup to track goals, tasks, and shipped updates."
              />
            </View>
          )
        }
        renderItem={({ item }) => {
          const isOwner = item.ownerId === me?.id;
          return (
            <View style={[styles.card, SHADOWS.sm]}>
              <View style={styles.cardTop}>
                <Text style={styles.roomTitle}>{item.title}</Text>
                <View
                  style={[
                    styles.statusPill,
                    {
                      backgroundColor:
                        item.status === 'SHIPPED' ? COLORS.successSoft : COLORS.primarySoft,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      {
                        color: item.status === 'SHIPPED' ? COLORS.success : COLORS.primary,
                      },
                    ]}
                  >
                    {item.status}
                  </Text>
                </View>
              </View>

              <Text style={styles.goalText}>{item.goal}</Text>

              <View style={styles.membersWrap}>
                {item.members.map((m) => (
                  <TouchableOpacity
                    key={m.userId}
                    activeOpacity={0.75}
                    onPress={() => openMemberProfile(m.userId)}
                    style={styles.memberChip}
                  >
                    <Text style={styles.memberChipText}>
                      {m.user?.profile?.fullName || 'Member'}
                    </Text>
                  </TouchableOpacity>
                ))}
                {isOwner ? (
                  <TouchableOpacity
                    onPress={() => void openInviteModal(item)}
                    style={styles.inviteChip}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="person-add-outline" size={13} color={COLORS.surface} />
                    <Text style={styles.inviteChipText}>Invite</Text>
                  </TouchableOpacity>
                ) : me?.id ? (
                  <TouchableOpacity
                    onPress={() => void leaveOrRemoveMember(item.id, me.id)}
                    style={styles.leaveChip}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.leaveChipText}>Leave</Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              <View style={styles.sectionBox}>
                <View style={styles.subHeaderRow}>
                  <Text style={styles.subHeading}>Tasks</Text>
                  {item.tasks.length > 0 ? (
                    <Text style={styles.progressText}>
                      {item.tasks.filter((t) => t.isDone).length}/{item.tasks.length} done
                    </Text>
                  ) : null}
                </View>
                {item.tasks.map((task) => (
                  <TouchableOpacity
                    key={task.id}
                    onPress={() => void toggleTask(item.id, task.id, !task.isDone)}
                    style={styles.taskRow}
                  >
                    <Ionicons
                      name={task.isDone ? 'checkbox' : 'square-outline'}
                      size={18}
                      color={task.isDone ? COLORS.success : COLORS.textSecondary}
                    />
                    <Text style={[styles.taskText, task.isDone && styles.taskDone]}>
                      {task.title}
                    </Text>
                  </TouchableOpacity>
                ))}
                <View style={styles.inlineAdd}>
                  <TextInput
                    value={taskDrafts[item.id] || ''}
                    onChangeText={(t) => setTaskDrafts((p) => ({ ...p, [item.id]: t }))}
                    placeholder="Add a task"
                    placeholderTextColor={COLORS.textSecondary}
                    style={styles.inlineInput}
                    returnKeyType="done"
                    onSubmitEditing={() => void addTask(item.id)}
                  />
                  <Button
                    title="Add"
                    variant="soft"
                    onPress={() => void addTask(item.id)}
                    style={styles.inlineBtn}
                  />
                </View>
              </View>

              <View style={styles.sectionBox}>
                <Text style={styles.subHeading}>Updates</Text>
                {item.updates.slice(0, 3).map((u) => (
                  <View key={u.id} style={styles.updateRow}>
                    <TouchableOpacity
                      activeOpacity={0.75}
                      onPress={() => openMemberProfile(u.author?.id || u.authorId)}
                    >
                      <Text style={styles.updateAuthor}>
                        {u.author?.profile?.fullName || 'Member'}
                      </Text>
                    </TouchableOpacity>
                    <Text style={styles.updateLine}>{u.content}</Text>
                  </View>
                ))}
                <View style={styles.inlineAdd}>
                  <TextInput
                    value={updateDrafts[item.id] || ''}
                    onChangeText={(t) => setUpdateDrafts((p) => ({ ...p, [item.id]: t }))}
                    placeholder="Share a progress update"
                    placeholderTextColor={COLORS.textSecondary}
                    style={styles.inlineInput}
                    returnKeyType="done"
                    onSubmitEditing={() => void addUpdate(item.id)}
                  />
                  <Button
                    title="Post"
                    variant="outline"
                    onPress={() => void addUpdate(item.id)}
                    style={styles.inlineBtn}
                  />
                </View>
              </View>

              {isOwner && item.status === 'ACTIVE' ? (
                <Button
                  title="Mark Project Shipped"
                  icon="rocket-outline"
                  onPress={() => void markShipped(item.id)}
                  style={{ marginTop: 16 }}
                />
              ) : null}
            </View>
          );
        }}
      />

      <Modal
        visible={createOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCreateOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setCreateOpen(false)}>
          <Pressable style={styles.modalCard} onPress={() => undefined}>
            <Text style={styles.modalTitle}>New Build Together Room</Text>
            <Input
              label="Room Title *"
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. Merchant QR Pilot"
            />
            <Input
              label="Shared Goal *"
              value={goal}
              onChangeText={setGoal}
              multiline
              placeholder="Ship working MVP in 3 weeks"
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button
                title="Cancel"
                variant="outline"
                onPress={() => setCreateOpen(false)}
                style={{ flex: 1 }}
              />
              <Button
                title="Create"
                loading={saving}
                onPress={handleCreate}
                style={{ flex: 1 }}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={inviteRoom !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setInviteRoom(null)}
      >
        <Pressable style={styles.backdrop} onPress={() => setInviteRoom(null)}>
          <Pressable style={styles.modalCard} onPress={() => undefined}>
            <View style={styles.inviteModalHeader}>
              <Text style={styles.modalTitle}>Invite to {inviteRoom?.title}</Text>
              <TouchableOpacity onPress={() => setInviteRoom(null)}>
                <Ionicons name="close" size={20} color={COLORS.dark} />
              </TouchableOpacity>
            </View>
            <TextInput
              value={inviteSearch}
              onChangeText={setInviteSearch}
              placeholder="Search builders by name"
              placeholderTextColor={COLORS.textSecondary}
              style={[styles.inlineInput, { flex: 0, marginBottom: 10 }]}
            />
            <FlatList
              data={candidates.filter((c) =>
                c.fullName.toLowerCase().includes(inviteSearch.trim().toLowerCase()),
              )}
              keyExtractor={(c) => c.id}
              style={{ maxHeight: 280 }}
              ListEmptyComponent={
                <Text style={styles.emptyCandidatesText}>
                  No available members to invite right now.
                </Text>
              }
              renderItem={({ item: person }) => (
                <View style={styles.candidateRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.candidateName}>{person.fullName}</Text>
                    {person.profession ? (
                      <Text style={styles.candidateMeta}>{person.profession}</Text>
                    ) : null}
                  </View>
                  <Button
                    title="Invite"
                    variant="soft"
                    loading={invitingUserId === person.id}
                    onPress={() => void inviteMember(person.id)}
                    style={styles.candidateBtn}
                  />
                </View>
              )}
            />
          </Pressable>
        </Pressable>
      </Modal>

      <CustomModal
        visible={errorModal !== null}
        title="Unable to complete action"
        message={errorModal || ''}
        icon="alert-circle-outline"
        destructive
        confirmText="Okay"
        cancelText={null}
        onConfirm={() => setErrorModal(null)}
        onClose={() => setErrorModal(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    paddingHorizontal: SPACING.md,
    paddingTop: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerInner: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    gap: 12,
  },
  kicker: { fontFamily: FONTS.sansBold, fontSize: 10, letterSpacing: 1.2, color: COLORS.accent },
  pageTitle: { fontFamily: FONTS.displaySemiBold, fontSize: 22, color: COLORS.dark },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 12,
  },
  newBtnText: { fontFamily: FONTS.sansSemiBold, fontSize: 13, color: COLORS.surface },
  list: { padding: SPACING.md, paddingBottom: 80 },
  centered: { width: '100%', maxWidth: 600, alignSelf: 'center' },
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
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  roomTitle: { ...TYPOGRAPHY.h3, color: COLORS.dark, flex: 1 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  statusText: { fontFamily: FONTS.sansBold, fontSize: 10.5 },
  goalText: { ...TYPOGRAPHY.body, color: COLORS.dark, marginTop: 8, lineHeight: 21 },
  membersWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 12,
  },
  memberChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: COLORS.surfaceMuted,
  },
  memberChipText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    color: COLORS.primary,
  },
  inviteChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: COLORS.primary,
  },
  inviteChipText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    color: COLORS.surface,
  },
  leaveChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: COLORS.errorSoft,
  },
  leaveChipText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    color: COLORS.error,
  },
  inviteModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  emptyCandidatesText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    textAlign: 'center',
    paddingVertical: 20,
  },
  candidateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceMuted,
  },
  candidateName: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 14,
    color: COLORS.dark,
  },
  candidateMeta: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  candidateBtn: {
    minHeight: 34,
    paddingHorizontal: 12,
  },
  sectionBox: {
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceMuted,
  },
  subHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  subHeading: { fontFamily: FONTS.sansSemiBold, fontSize: 13, color: COLORS.dark, marginBottom: 6 },
  progressText: { fontFamily: FONTS.sansMedium, fontSize: 12, color: COLORS.textSecondary },
  taskRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5 },
  taskText: { ...TYPOGRAPHY.body, color: COLORS.dark, flex: 1 },
  taskDone: { textDecorationLine: 'line-through', color: COLORS.textSecondary },
  updateRow: {
    backgroundColor: COLORS.background,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 6,
  },
  updateAuthor: { fontFamily: FONTS.sansSemiBold, fontSize: 12, color: COLORS.primary, marginBottom: 2 },
  updateLine: { ...TYPOGRAPHY.caption, color: COLORS.textSecondary, lineHeight: 18 },
  inlineAdd: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  inlineInput: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
    paddingHorizontal: 12,
    fontFamily: FONTS.sansRegular,
    fontSize: 14,
    color: COLORS.dark,
  },
  inlineBtn: { height: 42, minHeight: 42, paddingHorizontal: 16 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(16,16,16,0.48)',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 20,
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
  },
  modalTitle: { ...TYPOGRAPHY.h3, color: COLORS.dark, marginBottom: 12 },
});
