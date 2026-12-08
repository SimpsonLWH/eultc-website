import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import Button from "@/components/ui/button";
import Card from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth";
import { isDevLoginEnabled } from "@/lib/auth/dev-login";
import { listRankings } from "@/lib/db/players";
import { listAdmins } from "@/lib/db/roles";
import { quickSignIn } from "./actions";
import SignInForm from "./sign-in-form";

export const metadata: Metadata = {
  title: "Sign in",
};

export const instant = false;

export default function SignInPage() {
  return (
    <Suspense
      fallback={
        <div
          aria-busy="true"
          className="min-h-64 rounded-surface squircle bg-surface"
        />
      }
    >
      <SignInContent />
    </Suspense>
  );
}

async function SignInContent() {
  await connection();

  if (await getCurrentUser()) {
    redirect("/");
  }

  const devEnabled = isDevLoginEnabled();
  const quickAccounts = devEnabled ? await devQuickAccounts() : [];

  return (
    <div className="mx-auto w-full max-w-sm space-y-4 py-3 sm:py-10">
      <Card aria-labelledby="sign-in-title">
        <header className="mb-5 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-club-700">EULTC Clubhouse</p>
          <h1 id="sign-in-title" className="text-3xl font-semibold tracking-tight text-club-950">Sign in</h1>
          <p className="text-sm text-muted">Member access to fixtures, availability and team sheets.</p>
        </header>
        <SignInForm />
        <div className="mt-5 space-y-2 border-t border-line pt-4 text-xs leading-5 text-muted">
          <p><strong className="font-semibold text-ink">Forgot your password?</strong> Ask a captain for a one-time reset link.</p>
          <p><strong className="font-semibold text-ink">New member?</strong> Use the private registration link from a captain.</p>
        </div>
      </Card>
      {quickAccounts.length > 0 ? (
        <details className="rounded-surface border border-line bg-surface px-4">
          <summary className="cursor-pointer py-2 text-xs font-semibold text-muted">Development sign-in</summary>
          <div className="space-y-2 pb-3">
            {quickAccounts.map((account) => (
              <form key={account.email} action={quickSignIn}>
                <input name="email" type="hidden" value={account.email} />
                <Button className="w-full" type="submit" variant="secondary">
                  Continue as {account.label}
                </Button>
              </form>
            ))}
            <p className="text-xs leading-5 text-muted">
              No email is sent.
            </p>
          </div>
        </details>
      ) : null}
    </div>
  );
}

async function devQuickAccounts() {
  try {
    const [players, admins] = await Promise.all([listRankings(), listAdmins()]);
    const accounts: Array<{ label: string; email: string }> = [];

    if (players[0]) {
      accounts.push({ label: players[0].name, email: players[0].email });
    }
    if (admins[0]) {
      accounts.push({ label: "club captain", email: admins[0].email });
    }

    return accounts;
  } catch {
    return [];
  }
}
