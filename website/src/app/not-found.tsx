import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-cream px-4 text-center text-ink">
      <p className="text-xs font-semibold uppercase tracking-widest text-chai">
        404
      </p>
      <h1 className="mt-2 font-display text-3xl font-semibold sm:text-4xl">
        Page not found
      </h1>
      <p className="mt-3 max-w-md text-sm text-ink/75">
        The page you are looking for does not exist. Head back to Chiya Puff to
        explore the app.
      </p>
      <Link
        href="/"
        className="mt-6 rounded-full bg-espresso px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-chai"
      >
        Back to home
      </Link>
    </main>
  );
}
