'use client';

import React, { useEffect, useState } from 'react';
import { AdminShell } from '@/components/AdminShell';
import { ConfirmModal } from '@/components/ConfirmModal';
import { CardListSkeleton } from '@/components/Skeleton';
import { api } from '@/services/api';
import { AdminStory } from '@/types';

export default function StoriesModerationPage() {
  const [stories, setStories] = useState<AdminStory[]>([]);
  const [loading, setLoading] = useState(true);
  const [removeTarget, setRemoveTarget] = useState<AdminStory | null>(null);

  const loadStories = async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/stories?limit=50');
      setStories(res.data.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStories();
  }, []);

  const moderate = async (id: string, visibility: string) => {
    await api.patch(`/admin/stories/${id}/moderate`, {
      visibility,
      reason: `Moderator set visibility to ${visibility}`,
    });
    await loadStories();
  };

  return (
    <AdminShell>
      <div className="mb-6">
        <h1 className="font-display text-2xl font-semibold text-dark">Guff Story Moderation</h1>
        <p className="mt-1 text-sm text-secondary">
          Review published meetup stories and enforce community guidelines.
        </p>
      </div>

      {loading ? (
        <CardListSkeleton count={4} />
      ) : (
        <div className="space-y-3">
        {stories.map((s) => (
          <div
            key={s.id}
            className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-medium text-dark">{s.title}</h2>
                <span className="rounded-full border border-border bg-background px-2 py-0.5 text-xs text-secondary">
                  {s.visibility}
                </span>
              </div>
              <p className="mt-1 text-sm text-secondary">{s.summary}</p>
              <p className="mt-1 text-xs text-secondary">
                By {s.author.profile?.fullName || s.author.email}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                onClick={() => moderate(s.id, 'PUBLIC')}
                className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-dark hover:bg-background"
              >
                Approve
              </button>
              <button
                onClick={() => setRemoveTarget(s)}
                className="rounded-lg border border-error/30 bg-error/10 px-3 py-1.5 text-xs font-medium text-error"
              >
                Remove
              </button>
            </div>
          </div>
        ))}
      </div>
      )}

      <ConfirmModal
        open={removeTarget !== null}
        title="Remove Guff Story?"
        message={`"${removeTarget?.title ?? ''}" will be hidden from the public feed and logged in the audit trail.`}
        confirmLabel="Remove Story"
        destructive
        onConfirm={async () => {
          if (!removeTarget) return;
          await moderate(removeTarget.id, 'REMOVED');
          setRemoveTarget(null);
        }}
        onClose={() => setRemoveTarget(null)}
      />
    </AdminShell>
  );
}
