'use client';

import React, { useEffect, useState } from 'react';
import { AdminShell } from '@/components/AdminShell';
import { CardListSkeleton } from '@/components/Skeleton';
import { api } from '@/services/api';
import { AdminReport } from '@/types';

export default function ReportsPage() {
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [loading, setLoading] = useState(true);

  const loadReports = async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/reports?limit=50');
      setReports(res.data.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadReports();
  }, []);

  const resolve = async (id: string, status: 'RESOLVED' | 'DISMISSED') => {
    await api.patch(`/admin/reports/${id}/resolve`, {
      status,
      resolution: `Marked as ${status.toLowerCase()} by moderator`,
    });
    await loadReports();
  };

  return (
    <AdminShell>
      <div className="mb-6">
        <h1 className="font-display text-2xl font-semibold text-dark">Reports & Safety Queue</h1>
        <p className="mt-1 text-sm text-secondary">
          Investigate user reports on profiles, proposals, stories, problems, and comments.
        </p>
      </div>

      {loading ? (
        <CardListSkeleton count={4} />
      ) : (
        <div className="space-y-3">
        {reports.map((r) => (
          <div
            key={r.id}
            className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded bg-background px-2 py-0.5 text-xs font-medium text-dark border border-border">
                  {r.targetType}
                </span>
                <span className="font-medium text-dark">{r.reason}</span>
                <span className="text-xs text-secondary">({r.status})</span>
              </div>
              {r.description && <p className="mt-1 text-sm text-secondary">{r.description}</p>}
              <p className="mt-1 text-xs text-secondary">
                Reported by {r.reporter.profile?.fullName || r.reporter.email}
              </p>
            </div>
            {r.status === 'OPEN' && (
              <div className="flex shrink-0 gap-2">
                <button
                  onClick={() => resolve(r.id, 'RESOLVED')}
                  className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Resolve
                </button>
                <button
                  onClick={() => resolve(r.id, 'DISMISSED')}
                  className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-secondary"
                >
                  Dismiss
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
      )}
    </AdminShell>
  );
}
