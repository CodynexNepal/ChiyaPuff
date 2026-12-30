'use client';

import React, { useEffect, useState } from 'react';
import { AdminShell } from '@/components/AdminShell';
import { TableSkeleton } from '@/components/Skeleton';
import { api } from '@/services/api';
import { AuditLogItem } from '@/types';

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/admin/audit-logs?limit=100')
      .then((res) => setLogs(res.data.data))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AdminShell>
      <div className="mb-6">
        <h1 className="font-display text-2xl font-semibold text-dark">Audit Logs</h1>
        <p className="mt-1 text-sm text-secondary">
          Immutable record of administrative, moderation, and authentication events.
        </p>
      </div>

      {loading ? (
        <TableSkeleton rows={8} cols={4} />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-background text-xs text-secondary">
            <tr>
              <th className="px-4 py-3 font-medium">Timestamp</th>
              <th className="px-4 py-3 font-medium">Actor</th>
              <th className="px-4 py-3 font-medium">Action</th>
              <th className="px-4 py-3 font-medium">Entity</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {logs.map((log) => (
              <tr key={log.id}>
                <td className="px-4 py-3 text-xs text-secondary tabular-nums">
                  {new Date(log.createdAt).toLocaleString()}
                </td>
                <td className="px-4 py-3 text-xs text-dark">
                  {log.actor?.email || 'System'}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-dark">{log.action}</td>
                <td className="px-4 py-3 text-xs text-secondary">
                  {log.entityType} {log.entityId ? `(${log.entityId.slice(0, 8)}...)` : ''}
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
