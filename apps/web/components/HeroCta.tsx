"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { Button } from "./ui/button";

// the token only changes on sign-in/out, which navigates away
const noopSubscribe = () => () => {};

export function HeroCta() {
  // server snapshot false, client reads the token after hydration
  const isLoggedIn = useSyncExternalStore(noopSubscribe, () => !!localStorage.getItem("token"), () => false);

  return (
    <div className="flex flex-wrap gap-3">
      <Button size="lg" asChild>
        <Link href={isLoggedIn ? "/dashboard" : "/sign-up"}>{isLoggedIn ? "Open your rooms" : "Start a board"}</Link>
      </Button>
      <Button variant="outline" size="lg" asChild>
        <a href="#how-it-works">How it works</a>
      </Button>
    </div>
  );
}
