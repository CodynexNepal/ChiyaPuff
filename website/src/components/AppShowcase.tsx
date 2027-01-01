'use client';

import React, { useState } from 'react';
import { Calendar, Compass, Newspaper, User } from 'lucide-react';

interface ShowcaseItem {
  id: string;
  label: string;
  title: string;
  summary: string;
  points: string[];
  screenshot: string;
  secondaryScreenshot?: string;
  icon: React.ReactNode;
}

const SHOWCASE_ITEMS: ShowcaseItem[] = [
  {
    id: 'discover',
    label: 'Discover & Circles',
    title: 'Transparent matching and small-group Tea Circles',
    summary:
      'Rule-based matching connects you with builders by complementary skills, shared interests, goals, and approximate area. Every suggestion explains why it appears, and Tea Circles host 4–8 person topic meetups with RSVP and waitlists.',
    points: [
      'Rule-based recommendations with clear reasons and one-tap dismiss or hide',
      'Optional Nearby filter using approximate area (~1.1 km), never home coordinates',
      'Join or host Tea Circles (4–8 people) with RSVP, waitlist, and host profiles',
    ],
    screenshot: '/screenshots/discover-cards.png',
    icon: <Compass className="h-4 w-4" />,
  },
  {
    id: 'proposals',
    label: 'Tea Proposals',
    title: 'Structured invitations to meet in public',
    summary:
      'Replace awkward cold DMs with a clear agenda: propose a topic, pick a time and duration, and pin a public cafe or coworking space on the map.',
    points: [
      'Track Received and Sent proposals with clear status transitions and daily limits',
      'Direct chat opens only after acceptance, with trusted-contact safety sharing',
      'Both participants confirm attendance, save to calendar, and leave private feedback',
    ],
    screenshot: '/screenshots/proposals-received.png',
    secondaryScreenshot: '/screenshots/proposals-sent.png',
    icon: <Calendar className="h-4 w-4" />,
  },
  {
    id: 'feed',
    label: 'Opportunity Feed',
    title: 'Five focused categories for builders, not endless scrolling',
    summary:
      'Publish Problems, Building Now updates, Collaboration asks, Tea Stories, and Discussions—each with purpose-built actions and post-level Creator Analytics.',
    points: [
      'Filter by Problems, Building Now, Collaboration, Tea Stories, or Discussions',
      'Offer help, express interest, reply, or propose a cup of tea directly from a card',
      'Track impressions, unique reach, engagement rate, and meetup attribution',
    ],
    screenshot: '/screenshots/feed-stories.png',
    icon: <Newspaper className="h-4 w-4" />,
  },
  {
    id: 'profile',
    label: 'Profiles & Analytics',
    title: 'Evidence-based reputation, Build Rooms, and Impact Analytics',
    summary:
      'Profiles highlight verifiable meetups kept, help confirmed, and projects shipped—alongside Build Together rooms, privacy-safe profile view insights, and Creator & Real-World Impact Analytics.',
    points: [
      'Evidence-based reputation from completed meetups, confirmed help, and shipped rooms',
      'Invite-only Build Together rooms with member roles, goals, tasks, and updates',
      'Creator & Real-World Impact Analytics tracking impressions, unique reach, and proposal-to-meetup conversions',
    ],
    screenshot: '/screenshots/profile-screen.png',
    icon: <User className="h-4 w-4" />,
  },
];

export function AppShowcase() {
  const [activeId, setActiveId] = useState<string>('discover');
  const current = SHOWCASE_ITEMS.find((item) => item.id === activeId) ?? SHOWCASE_ITEMS[0];

  return (
    <div className="mt-10 grid items-center gap-10 lg:grid-cols-12">
      <div className="lg:col-span-5 space-y-6">
        <div className="flex flex-wrap gap-2">
          {SHOWCASE_ITEMS.map((item) => {
            const active = item.id === current.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveId(item.id)}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-espresso text-white'
                    : 'border border-sand bg-white text-ink hover:border-espresso/40'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="space-y-4 pt-2">
          <h3 className="font-display text-2xl font-semibold leading-snug text-ink sm:text-3xl">
            {current.title}
          </h3>
          <p className="text-base leading-relaxed text-ink/75">{current.summary}</p>
          <ul className="space-y-2.5 pt-1">
            {current.points.map((point) => (
              <li key={point} className="flex items-start gap-2.5 text-sm text-ink/85">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-chai" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="flex justify-center gap-5 lg:col-span-7">
        <div className="w-full max-w-[270px] rounded-[2.2rem] border-[6px] border-espresso bg-espresso p-1.5 shadow-xl sm:w-[295px] sm:max-w-none">
          <div className="overflow-hidden rounded-[1.8rem] bg-cream">
            <img
              src={current.screenshot}
              alt={`${current.label} screen in Cup of Tea`}
              className="h-auto w-full object-cover"
            />
          </div>
        </div>

        {current.secondaryScreenshot ? (
          <div className="hidden sm:block w-[250px] self-end rounded-[2rem] border-[6px] border-espresso bg-espresso p-1.5 shadow-lg">
            <div className="overflow-hidden rounded-[1.6rem] bg-cream">
              <img
                src={current.secondaryScreenshot}
                alt={`${current.label} secondary view in Cup of Tea`}
                className="h-auto w-full object-cover"
              />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
