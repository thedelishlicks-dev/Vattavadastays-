import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { Leaf } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { postLoginPath } from "@/lib/superadmin";

export const Route = createFileRoute("/login")({
  component: LoginPage,
  validateSearch: (search: Record<string, unknown>): { email?: string } => ({
    email: (search.email as string) ?? "",
  }),
});

function LoginPage() {
  const navigate = useNavigate();
  const { email: prefillEmail } = useSearch({ from: "/login" });

  const [email, setEmail] = useState(prefillEmail ?? "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [resetSending, setResetSending] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  // If already authed, redirect away
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) return;
      navigate({ to: postLoginPath(data.session.user?.email) });
    });
  }, [navigate]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const { data, error: authError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (authError) {
      setError(authError.message);
      setLoading(false);
      return;
    }

    navigate({ to: postLoginPath(data.user?.email) });
  }

  // "Forgot password?": email a reset link that opens /reset-password.
  // The same message is shown whether or not the email has an account, so this
  // screen cannot be used to find out who is registered.
  async function handleForgotPassword() {
    setError("");
    setResetSent(false);
    const trimmed = email.trim();
    if (!trimmed) {
      setError("Enter your email above first, then tap Forgot password.");
      return;
    }
    setResetSending(true);
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(trimmed, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setResetSending(false);
    if (resetError && /rate limit|too many|seconds/i.test(resetError.message)) {
      setError("Too many requests. Please wait a minute and try again.");
      return;
    }
    setResetSent(true);
  }

  return (
    <div className="min-h-dvh bg-muted/40 flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-card border border-border rounded-2xl shadow-sm p-6 md:p-8">
        {/* Brand */}
        <div className="flex items-center gap-3 mb-6">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Leaf className="h-5 w-5" />
          </span>
          <div>
            <div className="font-display text-lg font-semibold text-primary">stayidom.in</div>
            <div className="text-xs text-muted-foreground">Owner login</div>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        )}

        {resetSent && (
          <div className="mb-4 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-sm text-foreground">
            If an account exists for that email, a password reset link has been sent. Check your
            inbox (and spam). The link works for 1 hour.
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block">
            <span className="text-xs font-medium text-muted-foreground">Email</span>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
              placeholder="owner@example.com"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-muted-foreground">Password</span>
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
              placeholder="••••••••"
            />
          </label>

          <div className="-mt-1 text-right">
            <button
              type="button"
              onClick={handleForgotPassword}
              disabled={resetSending}
              className="text-xs text-primary hover:underline disabled:opacity-50"
            >
              {resetSending ? "Sending link…" : "Forgot password?"}
            </button>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-primary py-3 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
