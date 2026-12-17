"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main
      role="alert"
      className="grid min-h-dvh place-content-center gap-4 p-6 text-center"
    >
      <h1 className="text-2xl font-bold">We couldn’t load this page</h1>
      <p>Check your connection and try again.</p>
      <button
        className="rounded-xl bg-primary p-3 font-bold text-primary-foreground"
        onClick={reset}
      >
        Try again
      </button>
    </main>
  );
}
