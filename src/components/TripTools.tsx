import { Download } from "lucide-react";

export function TripTools({ id }: { id: string }) {
  return (
    <a
      href={"/offline.html#" + id}
      className="inline-flex shrink-0 min-h-11 items-center gap-2 text-sm font-bold"
    >
      <Download size={17} /> Offline, print &amp; export
    </a>
  );
}
