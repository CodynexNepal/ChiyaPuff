'use client';

import React, { useEffect, useState } from 'react';
import { AdminShell } from '@/components/AdminShell';
import { CardListSkeleton } from '@/components/Skeleton';
import { api } from '@/services/api';
import { AdminProblem } from '@/types';

export default function ProblemsModerationPage() {
  const [problems, setProblems] = useState<AdminProblem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadProblems = async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/problems?limit=50');
      setProblems(res.data.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadProblems();
  }, []);

  const updateStatus = async (id: string, status: string) => {
    await api.patch(`/admin/problems/${id}/moderate`, {
      status,
      reason: `Moderator updated problem status to ${status}`,
    });
    await loadProblems();
  };

  return (
    <AdminShell>
      <div className="mb-6">
        <h1 className="font-display text-2xl font-semibold text-dark">Problem Management</h1>
        <p className="mt-1 text-sm text-secondary">
          Review Problem of the Day submissions and archive off-topic posts.
        </p>
      </div>

      {loading ? (
        <CardListSkeleton count={4} />
      ) : (
        <div className="space-y-3">
        {problems.map((p) => (
          <div
            key={p.id}
            className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-medium text-dark">{p.title}</h2>
                <span className="rounded-full border border-border bg-background px-2 py-0.5 text-xs text-secondary">
                  {p.status}
                </span>
              </div>
              <p className="mt-1 text-xs text-secondary">
                {p.category?.name || 'Uncategorized'} · By{' '}
                {p.author.profile?.fullName || p.author.email}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                onClick={() => updateStatus(p.id, 'RESOLVED')}
                className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-success"
              >
                Mark Resolved
              </button>
              <button
                onClick={() => updateStatus(p.id, 'ARCHIVED')}
                className="rounded-lg border border-error/30 bg-error/10 px-3 py-1.5 text-xs font-medium text-error"
              >
                Archive
              </button>
            </div>
          </div>
        ))}
      </div>
      )}
    </AdminShell>
  );
}
