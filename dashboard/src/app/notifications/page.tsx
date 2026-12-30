'use client';

import React, { useState } from 'react';
import { AdminShell } from '@/components/AdminShell';
import { api } from '@/services/api';

export default function BroadcastNotificationsPage() {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [result, setResult] = useState<string | null>(null);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setResult(null);
    const res = await api.post('/admin/notifications/broadcast', { title, body });
    setResult(`Broadcast sent to ${res.data.data.sentCount} active members.`);
    setTitle('');
    setBody('');
  };

  return (
    <AdminShell>
      <div className="mb-6">
        <h1 className="font-display text-2xl font-semibold text-dark">Notification Broadcasts</h1>
        <p className="mt-1 text-sm text-secondary">
          Send platform announcements and community updates to active members.
        </p>
      </div>

      <form
        onSubmit={handleSend}
        className="max-w-xl space-y-4 rounded-xl border border-border bg-surface p-6"
      >
        {result && (
          <div className="rounded-lg border border-success/30 bg-success/10 px-4 py-3 text-sm text-success">
            {result}
          </div>
        )}
        <div>
          <label className="mb-1.5 block text-sm font-medium text-dark">Announcement Title</label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            className="w-full rounded-lg border border-border bg-background px-3.5 py-2.5 text-sm text-dark"
            placeholder="Kathmandu Founders Chiya Meetup"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-dark">Message</label>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            required
            rows={4}
            className="w-full rounded-lg border border-border bg-background px-3.5 py-2.5 text-sm text-dark"
            placeholder="Share concise, actionable community updates..."
          />
        </div>
        <button
          type="submit"
          className="rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-white"
        >
          Send Broadcast
        </button>
      </form>
    </AdminShell>
  );
}
