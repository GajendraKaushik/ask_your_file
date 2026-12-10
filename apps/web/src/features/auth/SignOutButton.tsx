"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "../../components/ui/Button";
import { getBrowserSupabaseClient } from "../../lib/supabase/get-browser-supabase-client";

export function SignOutButton() {
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = useState(false);

  async function signOut() {
    setIsSigningOut(true);
    await getBrowserSupabaseClient().auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <Button variant="ghost" isLoading={isSigningOut} onClick={signOut}>
      Sign out
    </Button>
  );
}
