import { LoaderCircle } from "lucide-react";

export default function Loading() {
  return (
    <div
      role="status"
      className="grid min-h-80 place-content-center justify-items-center gap-3"
    >
      <LoaderCircle className="motion-safe:animate-spin" />
      Loading Triply…
    </div>
  );
}
