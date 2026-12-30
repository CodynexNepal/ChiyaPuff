'use client';

import React, { useState } from 'react';
import { Calendar, Compass, MessageSquare, Newspaper, User } from 'lucide-react';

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
    label: 'Discover people',
    title: 'Find builders nearby without guesswork',
    summary:
      'Filter by city, skills, startup interests, or approximate distance. Live presence badges show who is active right now, while exact coordinates stay private.',
    points: [
      'Search by profession, skill tags, or industry topics',
      'Optional Nearby filter using approximate area (~1.1 km)',
      'Follow builders directly or send a Chiya Proposal in one tap',
    ],
    screenshot: '/screenshots/discover-cards.png',
    icon: <Compass className="h-4 w-4" />,
  },
  {
    id: 'proposals',
    label: 'Chiya Proposals',
    title: 'Structured invitations to meet in public',
    summary:
      'Replace awkward cold DMs with a clear agenda: propose a topic, pick a time and duration, and pin a public cafe or coworking space on the map.',
    points: [
      'Track Received and Sent proposals with clear status transitions',
      'Attach GPS map pins or Google Maps links for public venues',
      'Both participants confirm attendance and save to their calendar',
    ],
    screenshot: '/screenshots/proposals-received.png',
    secondaryScreenshot: '/screenshots/proposals-sent.png',
    icon: <Calendar className="h-4 w-4" />,
  },
  {
    id: 'feed',
    label: 'Stories & Ideas',
    title: 'Document what came out of the meetup',
    summary:
      'After meeting over chiya, publish a Guff Story with photos, key takeaways, and collaboration outcomes—or post a real-world problem to find co-builders.',
    points: [
      'Switch between Latest community posts and people you follow',
      'Attach photos, full story notes, and collaboration outcomes',
      'Real-time likes, dislikes, editing, and direct profile links',
    ],
    screenshot: '/screenshots/feed-stories.png',
    icon: <Newspaper className="h-4 w-4" />,
  },
  {
    id: 'profile',
    label: 'Member Profiles',
    title: 'Your real-world track record, not vanity metrics',
    summary:
      'Profiles highlight completed Guffs, verified identity, skills, interests, and direct messaging—built to help two strangers know why they should meet.',
    points: [
      'Completed Guffs count, Followers, and Following lists',
      'Direct real-time chat with read receipts, reactions, and media sharing',
      'Granular privacy controls and notification preferences',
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

        <div className="flex items-center gap-2.5 border-t border-sand pt-4 text-xs font-medium text-ink/65">
          <MessageSquare className="h-4 w-4 text-chai" />
          <span>Real screenshots captured from the Chiya Puff React Native mobile app.</span>
        </div>
      </div>

      <div className="flex justify-center gap-5 lg:col-span-7">
        <div className="w-full max-w-[270px] rounded-[2.2rem] border-[6px] border-espresso bg-espresso p-1.5 shadow-xl sm:w-[295px] sm:max-w-none">
          <div className="overflow-hidden rounded-[1.8rem] bg-cream">
            <img
              src={current.screenshot}
              alt={`${current.label} screen in Chiya Puff`}
              className="h-auto w-full object-cover"
            />
          </div>
        </div>

        {current.secondaryScreenshot ? (
          <div className="hidden sm:block w-[250px] self-end rounded-[2rem] border-[6px] border-espresso bg-espresso p-1.5 shadow-lg">
            <div className="overflow-hidden rounded-[1.6rem] bg-cream">
              <img
                src={current.secondaryScreenshot}
                alt={`${current.label} secondary view in Chiya Puff`}
                className="h-auto w-full object-cover"
              />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
