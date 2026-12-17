import { Plane } from "lucide-react";

export function Brand() {
  return (
    <span className="inline-flex items-center gap-2 text-3xl font-extrabold tracking-[-.06em]">
      <span className="grid size-10 place-items-center rounded-[14px] bg-primary text-primary-foreground">
        <Plane aria-hidden size={25} strokeWidth={2.3} />
      </span>
      Triply
    </span>
  );
}
