import type { Metadata } from "next";
import { AuthCard } from "../../../features/auth/AuthCard";
import { ResetPasswordForm } from "../../../features/auth/ResetPasswordForm";

export const metadata: Metadata = { title: "Choose a new password" };

export default function ResetPasswordPage() {
  return (
    <AuthCard title="Choose a new password">
      <ResetPasswordForm />
    </AuthCard>
  );
}
