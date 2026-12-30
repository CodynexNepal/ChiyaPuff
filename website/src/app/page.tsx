import React from 'react';
import { AppShowcase } from '@/components/AppShowcase';
import {
  Briefcase,
  Coffee,
  Code2,
  Lightbulb,
  MapPin,
  ShieldCheck,
  Users,
} from 'lucide-react';

function ChiyaLogo() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-sand bg-white">
        <Coffee className="h-5 w-5 text-chai" />
      </div>
      <span className="font-display text-xl font-bold tracking-tight text-ink">
        Chiya Puff
      </span>
    </div>
  );
}

const WORKFLOW_STEPS = [
  {
    step: '1',
    title: 'Discover people worth meeting',
    description:
      'Browse founders, engineers, designers, and operators by skills, startup interests, or approximate neighborhood—never exposing exact home coordinates.',
    icon: <Users className="h-5 w-5 text-chai" />,
  },
  {
    step: '2',
    title: 'Send a Chiya Proposal',
    description:
      'Propose a clear conversation topic, time, duration, and public cafe or coworking spot with an optional map pin so both sides know what to expect.',
    icon: <MapPin className="h-5 w-5 text-chai" />,
  },
  {
    step: '3',
    title: 'Meet offline & confirm',
    description:
      'Add confirmed meetups directly to your device calendar, coordinate in real-time chat, and confirm attendance after your cup of chiya.',
    icon: <Coffee className="h-5 w-5 text-chai" />,
  },
  {
    step: '4',
    title: 'Share stories & solve problems',
    description:
      'Publish a Guff Story with photos and takeaways from your conversation, or post a Problem of the Day to invite collaborators.',
    icon: <Lightbulb className="h-5 w-5 text-chai" />,
  },
];

const AUDIENCE = [
  {
    title: 'Founders & co-founder seekers',
    body: 'Meet builders who share complementary skills and want to test ideas face-to-face before committing months of work.',
    icon: <Briefcase className="h-5 w-5 text-espresso" />,
  },
  {
    title: 'Engineers, designers & product builders',
    body: 'Step out of online echo chambers and talk architecture, product craft, and local market realities with peers in your city.',
    icon: <Code2 className="h-5 w-5 text-espresso" />,
  },
  {
    title: 'Mentors, investors & problem-solvers',
    body: 'Discover grounded, early-stage problems in fintech, logistics, education, and SaaS—and back people you have actually sat across the table from.',
    icon: <ShieldCheck className="h-5 w-5 text-espresso" />,
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-cream text-ink">
      {/* Navigation */}
      <header className="sticky top-0 z-30 border-b border-sand bg-cream/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
          <ChiyaLogo />
          <nav className="hidden items-center gap-7 text-sm font-medium text-ink/80 md:flex">
            <a href="#what-it-is" className="hover:text-ink">
              What it is
            </a>
            <a href="#inside-the-app" className="hover:text-ink">
              Inside the app
            </a>
            <a href="#who-uses-it" className="hover:text-ink">
              Who it is for
            </a>
          </nav>
          <a
            href="#get-started"
            className="rounded-full bg-espresso px-4 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90"
          >
            Get the app
          </a>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-6xl px-5 pb-16 pt-12 sm:px-8 sm:pt-16">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-6">
            <p className="inline-flex items-center gap-2 rounded-full border border-sand bg-white px-3.5 py-1.5 text-xs font-semibold text-chai">
              <span className="h-2 w-2 rounded-full bg-emerald" />
              Built for real conversations in Nepal and beyond
            </p>

            <h1 className="font-display text-4xl font-semibold leading-[1.12] tracking-tight text-ink sm:text-5xl">
              One cup. Two strangers. Endless possibilities.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-ink/75 sm:text-lg">
              Chiya Puff is a networking and collaboration app that turns online
              introductions into purposeful offline conversations over tea or
              coffee—around startups, technology, and real-world problem solving.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#inside-the-app"
                className="rounded-full bg-espresso px-6 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90"
              >
                Explore the app UI
              </a>
              <a
                href="#what-it-is"
                className="rounded-full border border-sand bg-white px-6 py-3 text-sm font-semibold text-ink hover:border-espresso/40"
              >
                How it works
              </a>
            </div>

            <p className="text-xs font-medium text-ink/60">
              Not a dating app. Not a noisy social feed. Built around verified
              public meetups and real collaboration.
            </p>
          </div>

          <div className="lg:col-span-6 flex justify-center lg:justify-end">
            <div className="relative flex items-center gap-4">
              <div className="w-[265px] sm:w-[295px] rounded-[2.3rem] border-[6px] border-espresso bg-espresso p-1.5 shadow-2xl">
                <div className="overflow-hidden rounded-[1.85rem] bg-cream">
                  <img
                    src="/screenshots/discover-hero.png"
                    alt="Chiya Puff Discover screen"
                    className="h-auto w-full object-cover"
                  />
                </div>
              </div>
              <div className="hidden sm:block w-[210px] -ml-10 mt-14 rounded-[1.9rem] border-[5px] border-espresso bg-espresso p-1 shadow-xl">
                <div className="overflow-hidden rounded-[1.5rem] bg-cream">
                  <img
                    src="/screenshots/feed-stories.png"
                    alt="Chiya Puff Stories and Ideas feed"
                    className="h-auto w-full object-cover"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* What it does */}
      <section id="what-it-is" className="border-t border-sand bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-semibold text-ink sm:text-4xl">
              What Chiya Puff does
            </h2>
            <p className="mt-3 text-base leading-relaxed text-ink/75">
              Every part of the product is designed to move two people from a
              shared interest to a safe, scheduled conversation at a public cafe.
            </p>
          </div>

          <div className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2">
            {WORKFLOW_STEPS.map((item) => (
              <div
                key={item.step}
                className="flex gap-4 border-t border-sand pt-6"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-sand bg-cream">
                  {item.icon}
                </div>
                <div>
                  <h3 className="font-display text-xl font-semibold text-ink">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink/75">
                    {item.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Inside the app - interactive real screenshots */}
      <section id="inside-the-app" className="border-t border-sand bg-cream py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-semibold text-ink sm:text-4xl">
              Inside the actual app
            </h2>
            <p className="mt-3 text-base leading-relaxed text-ink/75">
              No mockups—inspect the real Android and iOS screens powering Chiya Puff.
            </p>
          </div>

          <AppShowcase />
        </div>
      </section>

      {/* Who it is for */}
      <section id="who-uses-it" className="border-t border-sand bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-semibold text-ink sm:text-4xl">
              Who uses Chiya Puff
            </h2>
            <p className="mt-3 text-base leading-relaxed text-ink/75">
              People who prefer one honest 45-minute conversation over a hundred
              unread connection requests.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {AUDIENCE.map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-sand bg-cream/60 p-6"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sand bg-white">
                  {item.icon}
                </div>
                <h3 className="mt-4 font-display text-xl font-semibold text-ink">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink/75">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Closing CTA */}
      <section id="get-started" className="border-t border-sand bg-espresso py-16 text-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-8 px-5 sm:px-8 lg:flex-row lg:items-center">
          <div className="max-w-xl">
            <h2 className="font-display text-3xl font-semibold sm:text-4xl">
              Start your next conversation over chiya.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-white/75 sm:text-base">
              Available for Android and iOS via React Native &amp; Expo, backed by
              a dedicated REST + real-time messaging API.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a
              href="#inside-the-app"
              className="rounded-full bg-white px-6 py-3 text-sm font-semibold text-espresso transition-opacity hover:opacity-90"
            >
              View app screens
            </a>
            <a
              href="https://chiya-puff.vercel.app/api/v1/health"
              target="_blank"
              rel="noreferrer"
              className="rounded-full border border-white/25 px-6 py-3 text-sm font-semibold text-white hover:border-white/50"
            >
              API status
            </a>
          </div>
        </div>
      </section>

      <footer className="border-t border-sand bg-cream py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 text-xs text-ink/60 sm:flex-row sm:px-8">
          <ChiyaLogo />
          <p>One cup. Two strangers. Endless possibilities.</p>
        </div>
      </footer>
    </div>
  );
}
