'use client';

import React, { useEffect, useState } from 'react';
import { AdminShell } from '@/components/AdminShell';
import { TableSkeleton } from '@/components/Skeleton';
import { api } from '@/services/api';
import { AdminMeetup } from '@/types';

export default function MeetupsPage() {
  const [items, setItems] = useState<AdminMeetup[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/admin/meetups?limit=50')
      .then((res) => setItems(res.data.data))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AdminShell>
      <div className="mb-6">
        <h1 className="font-display text-2xl font-semibold text-dark">Meetup Monitoring</h1>
        <p className="mt-1 text-sm text-secondary">
          Scheduled, rescheduled, and completed offline Chiya meetups.
        </p>
      </div>

      {loading ? (
        <TableSkeleton rows={6} cols={5} />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-background text-xs text-secondary">
            <tr>
              <th className="px-4 py-3 font-medium">Meetup</th>
              <th className="px-4 py-3 font-medium">Participants</th>
              <th className="px-4 py-3 font-medium">Location</th>
              <th className="px-4 py-3 font-medium">Scheduled</th>
              <th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {items.map((m) => (
              <tr key={m.id}>
                <td className="px-4 py-3">
                  <div className="font-medium text-dark">{m.title}</div>
                  <div className="text-xs text-secondary">{m.topic}</div>
                </td>
                <td className="px-4 py-3 text-secondary">
                  {m.participants.map((p) => p.user.profile?.fullName || p.userId).join(' & ')}
                </td>
                <td className="px-4 py-3 text-secondary">{m.location}</td>
                <td className="px-4 py-3 text-secondary tabular-nums">
                  {new Date(m.scheduledAt).toLocaleString()}
                </td>
                <td className="px-4 py-3">
                  <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-xs font-medium text-dark">
                    {m.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}
    </AdminShell>
  );
}
