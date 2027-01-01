import React from 'react';
import { AppShowcase } from '@/components/AppShowcase';
import { SiteHeader } from '@/components/SiteHeader';
import {
  Briefcase,
  Coffee,
  Code2,
  Lightbulb,
  MapPin,
  ShieldCheck,
  Users,
} from 'lucide-react';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://chiyapuff.com';

function ChiyaLogo() {
  return (
    <div className="flex items-center gap-2.5">
      <img
        src="/logo.png"
        alt="Cup of Tea logo"
        width={36}
        height={36}
        className="h-9 w-9 rounded-xl border border-sand bg-white object-cover"
      />
      <span className="font-display text-xl font-bold tracking-tight text-ink">
        Cup of Tea
      </span>
    </div>
  );
}

const WORKFLOW_STEPS = [
  {
    step: '1',
    title: 'Discover people with transparent matching',
    description:
      'Find founders, engineers, and designers matched by complementary skills, shared interests, goals, and approximate area—every suggestion explains why it appears, and you can dismiss or hide anytime.',
    icon: <Users className="h-5 w-5 text-chai" />,
  },
  {
    step: '2',
    title: 'Send a Tea Proposal & meet safely',
    description:
      'Propose a clear purpose, suggested times, and a public cafe or coworking spot. Chat opens after acceptance, with trusted-contact safety sharing, private post-meetup feedback, and Tea Circles for 4–8 person group meetups.',
    icon: <MapPin className="h-5 w-5 text-chai" />,
  },
  {
    step: '3',
    title: 'Collaborate in Build Together rooms',
    description:
      'Turn a solved problem or completed meetup into an invite-only Build Together room with member roles, shared goals, tasks, progress updates, and real-world reputation backed by verifiable actions.',
    icon: <Coffee className="h-5 w-5 text-chai" />,
  },
  {
    step: '4',
    title: 'Share & measure real-world impact',
    description:
      'Post across five opportunity categories—Problems, Building Now, Collaboration, Tea Stories, and Discussions—and track impressions, unique reach, and real-world meetup conversions in Creator Analytics.',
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

const FAQS = [
  {
    question: 'What is Cup of Tea?',
    answer:
      'Cup of Tea is a real-world networking and collaboration platform that helps founders, software engineers, designers, and problem-solvers meet face-to-face over coffee or tea, form Build Together rooms, and join small-group Tea Circles.',
  },
  {
    question: 'Is Cup of Tea a dating app?',
    answer:
      'No. Cup of Tea is strictly built for professional networking, startup collaboration, mentorship, and problem solving in public cafes and coworking spaces.',
  },
  {
    question: 'How do Tea Proposals work?',
    answer:
      'Instead of sending vague cold messages, you send a structured Tea Proposal with a conversation topic, proposed time, duration, and public cafe or GPS pin. Both people confirm before meeting and can sync it to their calendar.',
  },
  {
    question: 'How does Cup of Tea protect my location privacy?',
    answer:
      'Discover filters use approximate city or neighborhood radius (~1.1 km) and never broadcast your exact home address. Public map pins are only shared inside specific meetup proposals.',
  },
  {
    question: 'Which platforms does Cup of Tea support?',
    answer:
      'Cup of Tea is currently available as a direct Android APK download. iOS support via TestFlight and the App Store is planned next.',
  },
];

const STRUCTURED_DATA = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      name: 'Cup of Tea',
      url: siteUrl,
      logo: `${siteUrl}/logo.png`,
      description:
        'A real-world networking and collaboration platform connecting founders, engineers, and builders over meaningful coffee and tea meetups, Build Together rooms, and Tea Circles.',
    },
    {
      '@type': 'SoftwareApplication',
      name: 'Cup of Tea',
      operatingSystem: 'Android',
      applicationCategory: 'SocialNetworkingApplication',
      description:
        'Discover builders nearby, send structured 45-minute Tea Proposals, coordinate in real-time chat, and share Tea Stories.',
      creator: {
        '@type': 'Organization',
        name: 'Codynex Nepal — Software Engineering & Digital Product Company',
        url: 'https://codynexnepal.netlify.app/',
      },
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
    },
    {
      '@type': 'FAQPage',
      mainEntity: FAQS.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.answer,
        },
      })),
    },
  ],
};

export default function HomePage() {
  return (
    <div className="min-h-screen bg-cream text-ink">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }}
      />

      <SiteHeader />

      {/* Hero */}
      <main>
        <section className="mx-auto max-w-6xl px-4 pb-14 pt-10 sm:px-8 sm:pb-16 sm:pt-16">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="space-y-6 lg:col-span-6">
              <h1 className="font-display text-3xl font-semibold leading-[1.12] tracking-tight text-ink sm:text-5xl">
                One cup. Two strangers. Endless possibilities.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-ink/75 sm:text-lg">
                Cup of Tea is a networking and collaboration app that turns online
                introductions into purposeful offline conversations over tea or
                coffee—around startups, technology, and real-world problem solving.
              </p>

              <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
                <a
                  href="/base.apk"
                  download="Cup-of-Tea.apk"
                  className="inline-flex justify-center rounded-full bg-espresso px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-chai"
                >
                  Download Android APK
                </a>
                <a
                  href="#inside-the-app"
                  className="inline-flex justify-center rounded-full border border-sand bg-white px-6 py-3 text-sm font-semibold text-ink transition-colors hover:border-espresso/40"
                >
                  Explore the app UI
                </a>
              </div>

              <p className="text-xs font-medium text-ink/60">
                Not a dating app. Not a noisy social feed. Built around verified
                public meetups and real collaboration.
              </p>
            </div>

            <div className="flex justify-center lg:col-span-6 lg:justify-end">
              <div className="relative flex items-center gap-4">
                <div className="w-full max-w-[265px] rounded-[2.2rem] border-[6px] border-espresso bg-espresso p-1.5 shadow-2xl sm:w-[295px] sm:max-w-none sm:rounded-[2.3rem]">
                  <div className="overflow-hidden rounded-[1.8rem] bg-cream sm:rounded-[1.85rem]">
                    <img
                      src="/screenshots/discover-hero.png"
                      alt="Cup of Tea Discover screen"
                      className="h-auto w-full object-cover"
                    />
                  </div>
                </div>
                <div className="-ml-10 mt-14 hidden w-[210px] rounded-[1.9rem] border-[5px] border-espresso bg-espresso p-1 shadow-xl sm:block">
                  <div className="overflow-hidden rounded-[1.5rem] bg-cream">
                    <img
                      src="/screenshots/feed-stories.png"
                      alt="Cup of Tea Stories and Ideas feed"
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
              What Cup of Tea does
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
              No mockups—inspect the real Android and iOS screens powering Cup of Tea.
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
              Who uses Cup of Tea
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

      {/* FAQ (SEO + AEO) */}
      <section id="faq" className="border-t border-sand bg-cream py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-8">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-semibold text-ink sm:text-4xl">
              Frequently asked questions
            </h2>
            <p className="mt-3 text-base leading-relaxed text-ink/75">
              Straight answers on how Cup of Tea works, who it is built for, and how privacy is handled.
            </p>
          </div>

          <dl className="mt-10 grid gap-6 md:grid-cols-2">
            {FAQS.map((item) => (
              <div
                key={item.question}
                className="rounded-2xl border border-sand bg-white p-6"
              >
                <dt className="font-display text-lg font-semibold text-ink">
                  {item.question}
                </dt>
                <dd className="mt-2 text-sm leading-relaxed text-ink/75">
                  {item.answer}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Closing CTA */}
      <section id="get-started" className="border-t border-sand bg-espresso py-16 text-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-8 px-4 sm:px-8 lg:flex-row lg:items-center">
          <div className="max-w-xl">
            <h2 className="font-display text-3xl font-semibold sm:text-4xl">
              Start your next conversation over tea.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-white/75 sm:text-base">
              Available now for Android (APK). Built for purposeful offline
              meetups, verified profiles, and real-time conversations.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a
              href="/base.apk"
              download="Cup-of-Tea.apk"
              className="rounded-full bg-white px-6 py-3 text-sm font-semibold text-espresso transition-opacity hover:opacity-90"
            >
              Download Android APK
            </a>
            <a
              href="#faq"
              className="rounded-full border border-white/25 px-6 py-3 text-sm font-semibold text-white transition-colors hover:border-white/50"
            >
              Read FAQ
            </a>
          </div>
        </div>
      </section>
      </main>

      <footer className="border-t border-sand bg-cream">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-8 sm:py-16">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-12">
            {/* Brand column */}
            <div className="space-y-4 lg:col-span-5">
              <ChiyaLogo />
              <p className="max-w-sm text-sm leading-relaxed text-ink/75">
                One cup. Two strangers. Endless possibilities. Real-world
                networking over tea and coffee for founders, engineers, and
                problem-solvers.
              </p>
              <div className="inline-flex items-center gap-2 rounded-full border border-sand bg-white px-3 py-1 text-xs font-medium text-ink/70">
                <span>Android APK</span>
                <span className="text-sand">•</span>
                <span>Kathmandu &amp; beyond</span>
              </div>
            </div>

            {/* Product links */}
            <div className="space-y-3 lg:col-span-3 lg:col-start-7">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-ink/50">
                Product
              </h3>
              <ul className="space-y-2.5 text-sm font-medium text-ink/80">
                <li>
                  <a href="#what-it-is" className="transition-colors hover:text-chai">
                    What it does
                  </a>
                </li>
                <li>
                  <a href="#inside-the-app" className="transition-colors hover:text-chai">
                    Inside the app
                  </a>
                </li>
                <li>
                  <a href="#who-uses-it" className="transition-colors hover:text-chai">
                    Who it is for
                  </a>
                </li>
                <li>
                  <a href="#faq" className="transition-colors hover:text-chai">
                    FAQ
                  </a>
                </li>
              </ul>
            </div>

            {/* Platform & resources */}
            <div className="space-y-3 lg:col-span-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-ink/50">
                Resources
              </h3>
              <ul className="space-y-2.5 text-sm font-medium text-ink/80">
                <li>
                  <a
                    href="/base.apk"
                    download="Cup-of-Tea.apk"
                    className="transition-colors hover:text-chai"
                  >
                    Get the app (APK)
                  </a>
                </li>
                <li>
                  <a href="/llms.txt" className="transition-colors hover:text-chai">
                    LLM &amp; AEO summary
                  </a>
                </li>
                <li>
                  <a href="/sitemap.xml" className="transition-colors hover:text-chai">
                    Sitemap
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-sand pt-6 text-xs text-ink/60 sm:flex-row sm:items-center">
            <p>&copy; {new Date().getFullYear()} Cup of Tea. All rights reserved.</p>
            <p>
              Developed by{' '}
              <a
                href="https://codynexnepal.netlify.app/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-ink/80 underline decoration-sand underline-offset-4 transition-colors hover:text-chai hover:decoration-chai"
              >
                Codynex Nepal — Software Engineering &amp; Digital Product Company
              </a>
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
