"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import axios from "axios";
import { Eye, EyeOff, CircleCheckBig } from "lucide-react";
import { API_URL } from "@/config";
import { PASSWORD_HINT, passwordError } from "@/lib/validate";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import AuthCard from "./AuthCard";

// "reset" spends a forgot-password link; "signup" spends a sign-up link and creates the account
export default function ResetPasswordForm({ mode = "reset" }: { mode?: "reset" | "signup" }) {
  const signup = mode === "signup";
  const again = signup ? "/sign-up" : "/forgot-password";
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async () => {
    if (!token || !newPassword || !confirmPassword) {
      setError("Please fill in all fields.");
      return;
    }
    if (passwordError(newPassword)) {
      setError(passwordError(newPassword));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      if (signup) {
        const res = await axios.post(`${API_URL}/auth/complete-sign-up`, { token, password: newPassword });
        localStorage.setItem("token", res.data.token);
        localStorage.setItem("userName", res.data.name ?? "");
        localStorage.setItem("userId", res.data.userId ?? "");
        router.push("/dashboard");
        return;
      }
      await axios.post(`${API_URL}/auth/reset-password`, { token, newPassword });
      setSuccess(true);
    } catch (err: unknown) {
      setError(
        axios.isAxiosError(err) && err.response?.data?.message
          ? err.response.data.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <AuthCard
        title="Password changed"
        subtitle="Sign in with your new password."
      >
        <div className="space-y-5 text-center">
          <div className="flex justify-center">
            <CircleCheckBig className="size-12 text-emerald-500" />
          </div>
          <p className="text-sm text-muted-foreground">
            You can now sign in with your new password.
          </p>
          <Button
            className="w-full"
            onClick={() => router.push("/sign-in")}
          >
            Go to sign in
          </Button>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title={signup ? "Choose your password" : "Reset your password"}
      subtitle={signup ? "Your email is confirmed. Pick a password to finish." : "Choose a new password for your account."}
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          handleSubmit();
        }}
        className="space-y-4"
      >
        {!token && (
          <p className="text-sm text-muted-foreground" role="alert">
            This page needs the link from your {signup ? "sign-up" : "reset"} email.{" "}
            <Link href={again} className="font-medium text-foreground underline underline-offset-4">
              Send a new one
            </Link>
          </p>
        )}

        <div className="space-y-1.5">
          <label className="text-sm font-medium">{signup ? "Password" : "New password"}</label>
          <div className="relative">
            <Input
              type={showNew ? "text" : "password"}
              placeholder="At least 8 characters"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="pr-10"
            />
            <button
              type="button"
              onClick={() => setShowNew(!showNew)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label={showNew ? "Hide password" : "Show password"}
            >
              {showNew ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
          <p className="text-xs text-muted-foreground">{PASSWORD_HINT}</p>
        </div>

        <div className="space-y-1.5">
          <label className="text-sm font-medium">{signup ? "Confirm password" : "Confirm new password"}</label>
          <div className="relative">
            <Input
              type={showConfirm ? "text" : "password"}
              placeholder="Re-enter your new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="pr-10"
            />
            <button
              type="button"
              onClick={() => setShowConfirm(!showConfirm)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label={showConfirm ? "Hide password" : "Show password"}
            >
              {showConfirm ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        <Button
          className="w-full"
          type="submit"
          disabled={loading}
        >
          {loading ? "Saving…" : signup ? "Create account" : "Set new password"}
        </Button>

        <p className="text-center text-sm text-muted-foreground">
          Link expired?{" "}
          <Link
            href={again}
            className="font-medium text-foreground underline decoration-foreground/30 underline-offset-4 transition-colors hover:decoration-foreground"
          >
            Send a new one
          </Link>
        </p>
      </form>
    </AuthCard>
  );
}
