import { cookies } from "next/headers";
import { session } from "@/server/session";
import { Brand } from "@/components/Brand";
import { Join } from "@/features/collaboration/Join";
export default async function JoinPage() {
  const identity = await session();
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto max-w-lg space-y-8 px-5 py-12"
    >
      <Brand />
      <Join
        signedIn={!!identity}
        pending={(await cookies()).has("triply-invite")}
      />
    </main>
  );
}
