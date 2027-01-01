import React, { useCallback, useEffect, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CustomModal } from '../components/CustomModal';
import { Button, EmptyState, Input } from '../components/UI';
import { CardListSkeleton } from '../components/Skeleton';
import { api } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../theme/tokens';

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
    content: string;
    createdAt: string;
    author: { profile?: { fullName?: string } | null };
  }>;
}

export function RoomsScreen() {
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
      setCreateOpen(false);
      setErrorModal(
        status === 404
          ? 'Build Together Rooms are not live on the server yet. Deploy the updated backend and run migrations first.'
          : 'Could not create room right now. Please try again.',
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

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerInner}>
          <View style={{ flex: 1 }}>
            <Text style={styles.kicker}>EXECUTION</Text>
            <Text style={styles.pageTitle}>Build Together Rooms</Text>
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
          <TouchableOpacity
            onPress={() => setCreateOpen(true)}
            style={styles.newBtn}
            activeOpacity={0.85}
          >
            <Ionicons name="add" size={16} color={COLORS.surface} />
            <Text style={styles.newBtnText}>New Room</Text>
          </TouchableOpacity>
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

      <FlatList
        data={rooms}
        keyExtractor={(r) => r.id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadRooms(true)} />}
        ListEmptyComponent={
          loading ? (
            <View style={styles.centered}>
              <CardListSkeleton count={2} />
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
          ) : (
            <View style={styles.centered}>
              <EmptyState
                icon="construct-outline"
                title="No Build Together rooms yet"
                subtitle="Start a room after a Tea meetup to track goals, tasks, and shipped updates."
              />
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

              <Text style={styles.goalText}>{item.goal}</Text>

              <Text style={styles.sectionLabel}>
                Members ({item.members.length}):{' '}
                {item.members.map((m) => m.user?.profile?.fullName || 'Member').join(', ')}
              </Text>

              <View style={styles.tasksBox}>
                <Text style={styles.subHeading}>Tasks</Text>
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
                  <View style={{ flex: 1 }}>
                    <Input
                      label=""
                      value={taskDrafts[item.id] || ''}
                      onChangeText={(t) => setTaskDrafts((p) => ({ ...p, [item.id]: t }))}
                      placeholder="Add a task"
                    />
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
                  <Button
                    title="Add"
                    variant="soft"
                    onPress={() => void addTask(item.id)}
                    style={styles.inlineBtn}
                  />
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

              <View style={styles.updatesBox}>
                <Text style={styles.subHeading}>Updates</Text>
                {item.updates.slice(0, 3).map((u) => (
                  <Text key={u.id} style={styles.updateLine}>
                    • {u.author?.profile?.fullName || 'Member'}: {u.content}
                  </Text>
                ))}
                <View style={styles.inlineAdd}>
                  <View style={{ flex: 1 }}>
                    <Input
                      label=""
                      value={updateDrafts[item.id] || ''}
                      onChangeText={(t) => setUpdateDrafts((p) => ({ ...p, [item.id]: t }))}
                      placeholder="Share a progress update"
                    />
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
                  <Button
                    title="Post"
                    variant="outline"
                    onPress={() => void addUpdate(item.id)}
                    style={styles.inlineBtn}
                  />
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

              {isOwner && item.status === 'ACTIVE' ? (
                <Button
                  title="Mark Project Shipped"
                  icon="rocket-outline"
                  onPress={() => void markShipped(item.id)}
                  style={{ marginTop: 12 }}
                />
              ) : null}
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
  goalText: { ...TYPOGRAPHY.body, color: COLORS.dark, marginTop: 8 },
  sectionLabel: { ...TYPOGRAPHY.caption, color: COLORS.textSecondary, marginTop: 8 },
  tasksBox: { marginTop: 14 },
  updatesBox: { marginTop: 12 },
  subHeading: { fontFamily: FONTS.sansSemiBold, fontSize: 13, color: COLORS.dark, marginBottom: 6 },
  taskRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  taskText: { ...TYPOGRAPHY.body, color: COLORS.dark, flex: 1 },
  taskDone: { textDecorationLine: 'line-through', color: COLORS.textSecondary },
  updateLine: { ...TYPOGRAPHY.caption, color: COLORS.dark, marginBottom: 4 },
  inlineAdd: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  inlineBtn: { minHeight: 42, paddingHorizontal: 14 },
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
