import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuthLayout, Field } from "./auth";

export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [{ title: "Set a new password — WasteWise AI" }, { name: "description", content: "Choose a new password for your WasteWise AI account." }, { property: "og:title", content: "Set a new password — WasteWise AI" }, { property: "og:description", content: "Choose a new password for your WasteWise AI account." }] }),
  component: ResetPage,
});

function ResetPage() {
  const navigate = useNavigate();
  const [pw, setPw] = useState(""); const [busy, setBusy] = useState(false); const [ready, setReady] = useState(false);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setReady(!!data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setReady(!!s));
    return () => data.subscription.unsubscribe();
  }, []);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pw.length < 8) return toast.error("Password must be at least 8 characters");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Password updated"); navigate({ to: "/dashboard", replace: true });
  }
  return (
    <AuthLayout>
      <h1 className="font-display text-3xl">Set a new password</h1>
      <p className="mt-2 text-sm text-muted-foreground">{ready ? "Choose a strong password you haven't used before." : "Open this page from the reset link in your email."}</p>
      <form onSubmit={submit} className="mt-7 space-y-4">
        <Field id="pw" label="New password"><Input id="pw" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" className="h-11" disabled={!ready} /></Field>
        <Button className="h-11 w-full" disabled={busy || !ready}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Update password</Button>
      </form>
    </AuthLayout>
  );
}
