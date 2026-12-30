'use client';

import { useEffect, useState } from 'react';
import { ArrowUpRight, Menu, X } from 'lucide-react';

const NAV_LINKS = [
  { href: '#what-it-is', label: 'What it is' },
  { href: '#inside-the-app', label: 'Inside the app' },
  { href: '#who-uses-it', label: 'Who it is for' },
  { href: '#faq', label: 'FAQ' },
];

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-40 transition-all duration-200 ${
        scrolled
          ? 'border-b border-sand/90 bg-cream/95 shadow-sm backdrop-blur-md'
          : 'border-b border-sand/50 bg-cream/85 backdrop-blur-md'
      }`}
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-8 sm:py-3.5">
        {/* Brand lockup */}
        <a
          href="#"
          className="group flex shrink-0 items-center gap-3"
          aria-label="Chiya Puff home"
        >
          <img
            src="/logo.png"
            alt="Chiya Puff logo"
            width={40}
            height={40}
            className="h-9 w-9 rounded-xl border border-sand bg-white object-cover shadow-sm transition-transform duration-200 group-hover:scale-[1.03] sm:h-10 sm:w-10"
          />
          <div className="flex flex-col">
            <span className="font-display text-lg font-bold leading-none tracking-tight text-ink sm:text-xl">
              Chiya Puff
            </span>
            <span className="mt-1 hidden text-[11px] font-medium leading-none text-ink/55 sm:block">
              Ideas, Startups and Collaboration
            </span>
          </div>
        </a>

        {/* Centered desktop navigation pill */}
        <nav
          className="hidden items-center gap-1 rounded-full border border-sand bg-white/80 p-1 shadow-sm md:flex"
          aria-label="Main navigation"
        >
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="rounded-full px-3.5 py-1.5 text-sm font-medium text-ink/75 transition-colors hover:bg-cream hover:text-ink"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Actions */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <a
            href="#inside-the-app"
            className="hidden text-sm font-medium text-ink/75 transition-colors hover:text-ink lg:inline-flex"
          >
            Preview UI
          </a>
          <a
            href="#get-started"
            className="inline-flex items-center gap-1.5 rounded-full bg-espresso px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-chai sm:px-5 sm:py-2.5 sm:text-sm"
          >
            Get the app
            <ArrowUpRight className="h-3.5 w-3.5 opacity-80" />
          </a>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-sand bg-white text-ink shadow-sm transition-colors hover:border-espresso/40 md:hidden"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {menuOpen && (
        <nav
          className="border-t border-sand bg-white/95 px-4 pb-4 pt-3 shadow-lg backdrop-blur-md md:hidden"
          aria-label="Mobile navigation"
        >
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className="flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium text-ink/85 transition-colors hover:bg-cream hover:text-ink"
              >
                <span>{link.label}</span>
                <span className="text-xs text-ink/40">-&gt;</span>
              </a>
            ))}
          </div>
          <div className="mt-3 border-t border-sand pt-3">
            <a
              href="#get-started"
              onClick={() => setMenuOpen(false)}
              className="flex w-full items-center justify-center gap-1.5 rounded-full bg-espresso px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-chai"
            >
              Get the app
              <ArrowUpRight className="h-4 w-4" />
            </a>
          </div>
        </nav>
      )}
    </header>
  );
}
