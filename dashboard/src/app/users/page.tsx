'use client';

import React, { useEffect, useState } from 'react';
import { AdminShell } from '@/components/AdminShell';
import { ConfirmModal } from '@/components/ConfirmModal';
import { TableSkeleton } from '@/components/Skeleton';
import { api } from '@/services/api';
import { AdminUser } from '@/types';

export default function UsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingStatus, setPendingStatus] = useState<{
    user: AdminUser;
    status: AdminUser['status'];
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/users?limit=50');
      setUsers(res.data.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadUsers();
  }, []);

  const toggleVerify = async (u: AdminUser) => {
    await api.patch(`/admin/users/${u.id}/verify`, {
      isVerifiedProfile: !u.isVerifiedProfile,
    });
    await loadUsers();
  };

  const confirmStatusChange = async () => {
    if (!pendingStatus) return;
    setSubmitting(true);
    try {
      await api.patch(`/admin/users/${pendingStatus.user.id}/status`, {
        status: pendingStatus.status,
        reason: `Admin updated status to ${pendingStatus.status}`,
      });
      setPendingStatus(null);
      await loadUsers();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AdminShell>
      <div className="mb-6">
        <h1 className="font-display text-2xl font-semibold text-dark">User Management</h1>
        <p className="mt-1 text-sm text-secondary">
          Verify member profiles, manage account status, and review activity.
        </p>
      </div>

      {loading ? (
        <TableSkeleton rows={6} cols={6} />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-background text-xs text-secondary">
              <tr>
                <th className="px-4 py-3 font-medium">Member</th>
                <th className="px-4 py-3 font-medium">Profession / City</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Verified</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-background/60">
                  <td className="px-4 py-3">
                    <div className="font-medium text-dark">
                      {u.profile?.fullName || 'Unnamed'}
                    </div>
                    <div className="text-xs text-secondary">{u.email}</div>
                  </td>
                  <td className="px-4 py-3 text-secondary">
                    {u.profile?.profession || '—'} · {u.profile?.city || '—'}
                  </td>
                  <td className="px-4 py-3 text-xs font-medium text-dark">{u.role}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        u.status === 'ACTIVE'
                          ? 'bg-success/10 text-success'
                          : 'bg-error/10 text-error'
                      }`}
                    >
                      {u.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => toggleVerify(u)}
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                        u.isVerifiedProfile
                          ? 'border-success/30 bg-success/10 text-success'
                          : 'border-border bg-background text-secondary'
                      }`}
                    >
                      {u.isVerifiedProfile ? 'Verified' : 'Verify'}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    {u.status === 'ACTIVE' ? (
                      <button
                        onClick={() => setPendingStatus({ user: u, status: 'SUSPENDED' })}
                        className="rounded-md border border-border px-2.5 py-1 text-xs text-error hover:bg-error/10"
                      >
                        Suspend
                      </button>
                    ) : (
                      <button
                        onClick={() => setPendingStatus({ user: u, status: 'ACTIVE' })}
                        className="rounded-md border border-border px-2.5 py-1 text-xs text-success hover:bg-success/10"
                      >
                        Restore
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmModal
        open={pendingStatus !== null}
        title={
          pendingStatus?.status === 'SUSPENDED'
            ? `Suspend ${pendingStatus.user.profile?.fullName || pendingStatus.user.email}?`
            : `Restore ${pendingStatus?.user.profile?.fullName || pendingStatus?.user.email}?`
        }
        message={
          pendingStatus?.status === 'SUSPENDED'
            ? 'The member will immediately lose access to the mobile app and API.'
            : 'The member will regain full access to their account.'
        }
        confirmLabel={pendingStatus?.status === 'SUSPENDED' ? 'Suspend User' : 'Restore User'}
        destructive={pendingStatus?.status === 'SUSPENDED'}
        loading={submitting}
        onConfirm={confirmStatusChange}
        onClose={() => setPendingStatus(null)}
      />
    </AdminShell>
  );
}
