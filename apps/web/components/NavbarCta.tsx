"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { Button } from "./ui/button";

// the token only changes on sign-in/out, which navigates away
const noopSubscribe = () => () => {};

export function NavbarCta() {
  // server snapshot false, client reads the token after hydration
  const isLoggedIn = useSyncExternalStore(noopSubscribe, () => !!localStorage.getItem("token"), () => false);

  if (isLoggedIn) {
    return (
      <Button size="sm" asChild>
        <Link href="/dashboard">Your rooms</Link>
      </Button>
    );
  }

  return (
    <>
      <Link href="/sign-in" className="hidden whitespace-nowrap px-3 text-sm text-muted-foreground sm:inline transition-colors hover:text-foreground">
        Sign in
      </Link>
      <Button size="sm" asChild>
        <Link href="/sign-up">Start a board</Link>
      </Button>
    </>
  );
}
