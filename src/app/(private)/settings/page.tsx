import { Install } from "@/features/offline/Device";
import Link from "next/link";
import { Notice } from "@/components/Notice";
import { Form, Field } from "@/components/ui/Form";
import { requireAccount } from "@/server/session";
import { Allowance } from "@/features/flights/Allowance";

export default async function Settings({
  searchParams,
}: PageProps<"/settings">) {
  const { user, name } = await requireAccount();
  return (
    <section className="max-w-lg">
      <h1 className="text-4xl font-extrabold tracking-tight">
        Account settings
      </h1>
      <p className="mb-8 mt-4 break-all text-muted-foreground">{user.email}</p>
      <Notice code={(await searchParams).notice} />
      <Form action="settings" label="Save changes">
        <Field name="display_name" value={name ?? ""} />
      </Form>
      <div className="mt-10 border-t pt-6">
        <h2 className="mb-3 text-xl font-bold">Security</h2>
        <Link href="/forgot">Reset password by email</Link>
      </div>
      <Install />
      <Allowance />
    </section>
  );
}
