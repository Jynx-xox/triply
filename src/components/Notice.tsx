import { messages } from "@/features/auth/messages";

export function Notice({ code }: { code?: string | string[] }) {
  const match = Object.entries(messages).find(([key]) => key === code);
  if (!match) return null;
  const success = ["saved", "signedout", "changed"].includes(match[0]);
  return (
    <p
      role={success ? "status" : "alert"}
      className={
        "my-5 rounded-xl bg-muted p-4 text-sm font-semibold " +
        (success ? "text-foreground" : "text-destructive")
      }
    >
      {match[1]}
    </p>
  );
}
