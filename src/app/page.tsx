import { redirect } from "next/navigation";
import { session } from "@/server/session";

export default async function Home() {
  redirect((await session()) ? "/trips" : "/login");
}
