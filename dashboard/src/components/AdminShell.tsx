'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  Coffee,
  CalendarCheck,
  BookOpen,
  Lightbulb,
  Flag,
  FolderKanban,
  Bell,
  FileText,
  LogOut,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { ChiyaLogo } from './ChiyaLogo';
import { api } from '@/services/api';

const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { href: '/', label: 'Dashboard', icon: LayoutDashboard },
      { href: '/users', label: 'Members', icon: Users },
    ],
  },
  {
    label: 'Networking & Content',
    items: [
      { href: '/proposals', label: 'Proposals', icon: Coffee },
      { href: '/meetups', label: 'Meetups', icon: CalendarCheck },
      { href: '/stories', label: 'Guff Stories', icon: BookOpen },
      { href: '/problems', label: 'Problems', icon: Lightbulb },
    ],
  },
  {
    label: 'Trust & Operations',
    items: [
      { href: '/reports', label: 'Reports', icon: Flag },
      { href: '/categories', label: 'Categories', icon: FolderKanban },
      { href: '/notifications', label: 'Broadcasts', icon: Bell },
      { href: '/audit-logs', label: 'Audit Logs', icon: FileText },
    ],
  },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [adminEmail, setAdminEmail] = useState<string>('admin@chiyaguff.com');

  useEffect(() => {
    api
      .get('/auth/me')
      .then((res) => {
        if (res.data?.data?.email) {
          setAdminEmail(res.data.data.email);
        }
      })
      .catch(() => {
        // handled by 401 interceptor
      });
  }, []);

  const handleLogout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore network error
    }
    router.push('/login');
  };

  const renderSidebarContent = (isCollapsed: boolean) => (
    <div className="flex h-full flex-col overflow-hidden bg-dark text-background">
      {/* Brand Header */}
      <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3.5">
        <Link href="/" className="flex items-center gap-3 overflow-hidden">
          <ChiyaLogo size={36} />
          {!isCollapsed && (
            <div className="min-w-0">
              <span className="block font-display text-lg font-semibold tracking-tight text-white">
                Chiya Puff
              </span>
              <span className="block text-[11px] font-medium uppercase tracking-wider text-accent">
                Operations
              </span>
            </div>
          )}
        </Link>

        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="hidden rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white lg:inline-flex"
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {isCollapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>
      </div>

      {/* Scrollable Grouped Navigation */}
      <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {!isCollapsed && (
              <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-widest text-white/45">
                {group.label}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    title={isCollapsed ? item.label : undefined}
                    className={`group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all ${
                      active
                        ? 'bg-background text-dark shadow-sm'
                        : 'text-white/80 hover:bg-white/10 hover:text-white'
                    } ${isCollapsed ? 'justify-center px-2' : ''}`}
                  >
                    {active && !isCollapsed && (
                      <span className="absolute left-1 top-1.5 bottom-1.5 w-1 rounded-full bg-accent" />
                    )}
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? 'text-primary' : 'text-white/70 group-hover:text-white'
                      }`}
                    />
                    {!isCollapsed && <span>{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Pinned Admin Footer + Logout */}
      <div className="shrink-0 border-t border-white/10 bg-dark p-3">
        {!isCollapsed && (
          <div className="mb-2 rounded-xl bg-white/5 px-3 py-2">
            <p className="truncate text-xs font-semibold text-white">{adminEmail}</p>
            <p className="text-[11px] text-white/55">Operations &amp; Trust</p>
          </div>
        )}
        <button
          type="button"
          onClick={handleLogout}
          title={isCollapsed ? 'Sign out' : undefined}
          className={`flex w-full items-center gap-3 rounded-xl bg-white/10 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-error/90 ${
            isCollapsed ? 'justify-center px-2' : ''
          }`}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!isCollapsed && <span>Sign out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden shrink-0 transition-all duration-200 lg:block ${
          collapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(collapsed)}</div>
      </aside>

      {/* Mobile & Tablet Slide-over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-dark/55 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 z-20 rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-white"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
            {renderSidebarContent(false)}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-surface/95 px-4 py-3 backdrop-blur-sm lg:hidden">
          <div className="flex items-center gap-2.5">
            <ChiyaLogo size={32} />
            <div>
              <span className="block font-display text-base font-semibold text-dark">
                Chiya Puff
              </span>
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-accent">
                Operations
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-xl border border-border bg-background p-2 text-dark hover:bg-border/40"
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
          </button>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
