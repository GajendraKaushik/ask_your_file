import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "../../../features/auth/AuthCard";
import { SignUpForm } from "../../../features/auth/SignUpForm";

export const metadata: Metadata = { title: "Create an account" };

export default function SignUpPage() {
  return (
    <AuthCard
      title="Create an account"
      subtitle="Your documents stay private to your account."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-brand-700 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <SignUpForm />
    </AuthCard>
  );
}
