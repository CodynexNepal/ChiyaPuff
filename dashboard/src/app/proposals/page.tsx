'use client';

import React, { useEffect, useState } from 'react';
import { AdminShell } from '@/components/AdminShell';
import { TableSkeleton } from '@/components/Skeleton';
import { api } from '@/services/api';
import { AdminProposal } from '@/types';

export default function ProposalsPage() {
  const [items, setItems] = useState<AdminProposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  const loadProposals = async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/proposals?limit=50');
      setItems(res.data.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    api
      .get('/auth/me')
      .then((res) => {
        if (res.data?.data?.id) setCurrentUserId(res.data.data.id);
      })
      .catch(() => {});
    void loadProposals();
  }, []);

  const handleAction = async (id: string, action: 'accept' | 'reject' | 'confirm') => {
    await api.post(`/proposals/${id}/${action}`, {});
    await loadProposals();
  };

  return (
    <AdminShell>
      <div className="mb-6">
        <h1 className="font-display text-2xl font-semibold text-dark">Proposal Monitoring</h1>
        <p className="mt-1 text-sm text-secondary">
          Track Chiya Proposals across pending, counter-proposed, and confirmed states.
        </p>
      </div>

      {loading ? (
        <TableSkeleton rows={6} cols={6} />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-background text-xs text-secondary">
              <tr>
                <th className="px-4 py-3 font-medium">Title / Topic</th>
                <th className="px-4 py-3 font-medium">Sender → Recipient</th>
                <th className="px-4 py-3 font-medium">Location</th>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((p) => {
                const isRecipient = currentUserId === p.recipient.id;
                const isParticipant = isRecipient || currentUserId === p.sender.id;
                return (
                  <tr key={p.id}>
                    <td className="px-4 py-3">
                      <div className="font-medium text-dark">{p.title}</div>
                      <div className="text-xs text-secondary">{p.topic}</div>
                    </td>
                    <td className="px-4 py-3 text-secondary">
                      {p.sender.profile?.fullName || p.sender.email} →{' '}
                      {p.recipient.profile?.fullName || p.recipient.email}
                    </td>
                    <td className="px-4 py-3 text-secondary">{p.suggestedLocation}</td>
                    <td className="px-4 py-3 text-secondary tabular-nums">
                      {new Date(p.proposedDateTime).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-xs font-medium text-dark">
                        {p.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      {isRecipient &&
                        (p.status === 'PENDING' || p.status === 'COUNTER_PROPOSED') && (
                          <>
                            <button
                              onClick={() => handleAction(p.id, 'accept')}
                              className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95"
                            >
                              Accept
                            </button>
                            <button
                              onClick={() => handleAction(p.id, 'reject')}
                              className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-error hover:bg-error/10"
                            >
                              Decline
                            </button>
                          </>
                        )}
                      {isParticipant && p.status === 'ACCEPTED' && (
                        <button
                          onClick={() => handleAction(p.id, 'confirm')}
                          className="rounded-lg bg-success px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95"
                        >
                          Confirm Meetup
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </AdminShell>
  );
}
