'use client';

import React, { useEffect, useState } from 'react';
import { AdminShell } from '@/components/AdminShell';
import { api } from '@/services/api';
import { CategoryItem } from '@/types';

export default function CategoriesPage() {
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const loadCategories = async () => {
    const res = await api.get('/admin/categories');
    setCategories(res.data.data);
  };

  useEffect(() => {
    void loadCategories();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await api.post('/admin/categories', { name, description });
    setName('');
    setDescription('');
    await loadCategories();
  };

  const toggleActive = async (c: CategoryItem) => {
    await api.patch(`/admin/categories/${c.id}`, { isActive: !c.isActive });
    await loadCategories();
  };

  return (
    <AdminShell>
      <div className="mb-6">
        <h1 className="font-display text-2xl font-semibold text-dark">Category Management</h1>
        <p className="mt-1 text-sm text-secondary">
          Curate discussion categories for Problem of the Day and discovery.
        </p>
      </div>

      <form
        onSubmit={handleCreate}
        className="mb-6 flex flex-col gap-3 rounded-xl border border-border bg-surface p-5 sm:flex-row"
      >
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Category name"
          className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm text-dark"
        />
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Short description"
          className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm text-dark"
        />
        <button
          type="submit"
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white"
        >
          Add Category
        </button>
      </form>

      <div className="space-y-2">
        {categories.map((c) => (
          <div
            key={c.id}
            className="flex items-center justify-between rounded-xl border border-border bg-surface px-5 py-3.5"
          >
            <div>
              <p className="font-medium text-dark">{c.name}</p>
              <p className="text-xs text-secondary">{c.description || c.slug}</p>
            </div>
            <button
              onClick={() => toggleActive(c)}
              className={`rounded-md border px-3 py-1 text-xs font-medium ${
                c.isActive
                  ? 'border-success/30 bg-success/10 text-success'
                  : 'border-border bg-background text-secondary'
              }`}
            >
              {c.isActive ? 'Active' : 'Inactive'}
            </button>
          </div>
        ))}
      </div>
    </AdminShell>
  );
}
