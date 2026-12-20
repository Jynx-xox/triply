import { canReset } from "@/server/recovery";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Brand } from "@/components/Brand";
import { Field, Form } from "@/components/ui/Form";
import { Notice } from "@/components/Notice";
import { session } from "@/server/session";
import { configuration } from "@/server/supabase/client";

const screens = [
  ["login", "Welcome back", "Sign in to your Triply account.", "Sign in"],
  [
    "register",
    "Create your account",
    "Use your email and a password with at least 10 characters.",
    "Create account",
  ],
  [
    "confirm",
    "Check your inbox",
    "Open the email from Triply and click the confirmation link. If you open it on another device, come back here to sign in.",
    "",
  ],
  [
    "forgot",
    "Forgot your password?",
    "We’ll email you a link to reset your password.",
    "Send reset link",
  ],
  [
    "check-email",
    "Check your inbox",
    "If your account exists, follow the reset link in your email. Open it in this browser to choose a new password.",
    "",
  ],
  [
    "reset",
    "Set a new password",
    "Use at least 10 characters.",
    "Update password",
  ],
];

export default async function AuthScreen({
  params,
  searchParams,
}: PageProps<"/[screen]">) {
  const { screen } = await params;
  const page = screens.find(([id]) => id === screen);
  if (!page) notFound();
  if ((screen === "login" || screen === "register") && (await session()))
    redirect("/trips");
  if (screen === "reset") {
    const identity = await session();
    if (!identity || !(await canReset(identity.client)))
      redirect("/forgot?notice=expired");
  }
  const inbox = screen === "confirm" || screen === "check-email";
  const login = screen === "login";
  const configured = Boolean(configuration());
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="grid min-h-dvh grid-cols-1 md:grid-cols-2 md:p-4"
    >
      <div className="p-5 md:hidden">
        <Brand />
      </div>
      <div className="landscape relative mx-5 h-24 sm:h-36 overflow-hidden rounded-3xl md:mx-0 md:h-auto">
        <div className="hidden p-10 text-[#093846] md:block">
          <Brand />
        </div>
        <p className="absolute bottom-[7%] left-[8%] hidden text-4xl font-extrabold tracking-tight text-white md:block lg:text-5xl">
          Your next trip
          <br />
          starts here.
        </p>
      </div>
      <section className="mx-auto flex min-w-0 w-full max-w-[480px] flex-col justify-center px-6 py-9 md:px-10 md:py-22">
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-[-.045em] lg:text-[42px]">
          {page[1]}
        </h1>
        <p className="mb-7 mt-3 text-muted-foreground">{page[2]}</p>
        <Notice code={configured ? (await searchParams).notice : "setup"} />
        {inbox ? (
          <p className="rounded-xl bg-muted p-4 text-sm">
            Can’t find the email? Check your spam folder and use the newest
            link.
          </p>
        ) : (
          <Form
            action={screen}
            label={page[3] ?? "Continue"}
            disabled={!configured}
          >
            {screen !== "reset" && <Field name="email" />}
            {(login || screen === "register" || screen === "reset") && (
              <Field name="password" fresh={!login} />
            )}
            {screen === "reset" && <Field name="repeat" />}
            {login && (
              <div className="text-right text-sm">
                <Link href="/forgot">Forgot password?</Link>
              </div>
            )}
          </Form>
        )}
        <div className="mt-7 text-center text-sm text-muted-foreground">
          {login ? (
            <>
              New to Triply? <Link href="/register">Create an account</Link>
            </>
          ) : (
            <Link href="/login">Back to sign in</Link>
          )}
          {screen === "check-email" && (
            <p className="mt-4">
              <Link href="/forgot">Request another link</Link>
            </p>
          )}
          {screen === "confirm" && (
            <p className="mt-4">
              <Link href="/register">Try registering again</Link>
            </p>
          )}
        </div>
      </section>
    </main>
  );
}
