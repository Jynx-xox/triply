import Link from "next/link";
export default function MissingTrip() {
  return (
    <section className="space-y-4">
      <h1 className="text-3xl font-bold">Trip unavailable</h1>
      <p>This page doesn’t exist or you don’t have access.</p>
      <Link href="/trips">Return to my trips</Link>
    </section>
  );
}
