'use client';
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-lg px-5 py-16">
      <h1>Your runs didn&apos;t load</h1>
      <p className="mt-4 text-dim">This usually means the database can&apos;t be reached. Free Supabase projects pause after a quiet week: open the project in Supabase to wake it, then try again.</p>
      <button onClick={reset} className="mt-6 rounded-sm bg-ink px-4 py-2 font-semibold text-night">Try again</button>
    </main>
  );
}
