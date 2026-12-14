import { Suspense } from "react";
import ResetPasswordForm from "@/components/ResetPasswordForm";

export default function VerifyEmail() {
  return (
    <Suspense>
      <ResetPasswordForm mode="signup" />
    </Suspense>
  );
}
