import { useState } from "react";
import { supabase } from "@/lib/supabase";

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resetSending, setResetSending] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  // Email a reset link that opens /reset-password. Same message whether or not
  // the account exists, so it cannot be used to discover registered emails.
  const handleForgotPassword = async () => {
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
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsSubmitting(true);
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (signInError) setError(signInError.message);
    } catch {
      setError("An unexpected error occurred. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh flex items-center justify-center bg-muted/40 px-4">
      <div className="w-full max-w-sm bg-card rounded-[28px] p-6 md:p-8 shadow-[0_12px_40px_rgba(28,25,23,0.10)]">
        <h1 className="font-display text-2xl font-semibold text-primary">Bleaf Admin</h1>
        <p className="mt-1 text-sm text-muted-foreground">Owner login</p>
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <label className="block">
            <span className="text-xs font-medium text-muted-foreground">Email</span>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="owner@example.com"
              autoComplete="email"
              className="mt-1.5 w-full rounded-xl border-0 bg-muted px-3.5 py-3 text-[15px] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-muted-foreground">Password</span>
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
              className="mt-1.5 w-full rounded-xl border-0 bg-muted px-3.5 py-3 text-[15px] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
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
          {resetSent && (
            <p className="text-xs text-muted-foreground">
              If an account exists for that email, a password reset link has been sent. Check your
              inbox (and spam). The link works for 1 hour.
            </p>
          )}
          {error && <p className="text-xs text-destructive">{error}</p>}
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-full bg-primary py-3 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
          >
            {isSubmitting ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
