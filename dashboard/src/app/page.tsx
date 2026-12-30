'use client';

import React, { useEffect, useState } from 'react';
import { AdminShell } from '@/components/AdminShell';
import { api } from '@/services/api';
import { OverviewAnalytics } from '@/types';

export default function OverviewPage() {
  const [stats, setStats] = useState<OverviewAnalytics | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get('/admin/analytics/overview')
      .then((res) => setStats(res.data.data))
      .catch(() => setError('Unable to load overview analytics. Ensure backend is running.'));
  }, []);

  const cards = stats
    ? [
        { label: 'Total Members', value: stats.totalUsers },
        { label: 'Active Accounts', value: stats.activeUsers },
        { label: 'Chiya Proposals', value: stats.totalProposals },
        { label: 'Scheduled Meetups', value: stats.confirmedMeetups },
        { label: 'Completed Guffs', value: stats.completedMeetups },
        { label: 'Open Problems', value: stats.openProblems },
        { label: 'Published Stories', value: stats.publishedStories },
        { label: 'Open Reports', value: stats.openReports, highlight: stats.openReports > 0 },
      ]
    : [];

  return (
    <AdminShell>
      <div className="mb-6">
        <h1 className="font-display text-2xl font-semibold text-dark">Platform Overview</h1>
        <p className="mt-1 text-sm text-secondary">
          Live operational metrics across Chiya Puff networking, meetups, and trust.
        </p>
      </div>

      {error && (
        <div className="mb-6 rounded-lg border border-error/30 bg-error/10 p-4 text-sm text-error">
          {error}
        </div>
      )}

      {!stats && !error ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="h-28 animate-pulse rounded-xl border border-border bg-surface" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((card) => (
            <div
              key={card.label}
              className={`rounded-xl border p-5 ${
                card.highlight
                  ? 'border-error/40 bg-error/5'
                  : 'border-border bg-surface'
              }`}
            >
              <p className="text-xs font-medium text-secondary">{card.label}</p>
              <p className="mt-3 font-display text-3xl font-semibold text-dark tabular-nums">
                {card.value}
              </p>
            </div>
          ))}
        </div>
      )}
    </AdminShell>
  );
}
