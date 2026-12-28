import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useGoogleLogin } from "@react-oauth/google";
import { Lock, Mail } from "@/components/icons";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { AuthField, FormProblem, GoogleButton, PasswordField } from "@/components/auth/AuthFields";
import { GoogleSignIn } from "@/components/auth/GoogleSignIn";
import { AuthShell } from "@/components/auth/AuthShell";
import { signInWithGoogle, signInWithGoogleProof, signInWithPassword } from "@/lib/auth-session";
import { askApp, isInApp } from "@/lib/native-app";
import { usePortal } from "@/lib/portal-state";
import { getReturnPath } from "@/lib/return-path";

export const Route = createFileRoute("/_shop/login")({
  head: () => ({ meta: [{ title: "Sign In — ReeVibes" }] }),
  component: () => (
    <GoogleSignIn>
      <ShopLoginPage />
    </GoogleSignIn>
  ),
});

const getMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong. Please try again.";

function ShopLoginPage() {
  const { startSession } = usePortal();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [googleProblem, setGoogleProblem] = useState<string | null>(null);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const openSession = async (signIn: () => ReturnType<typeof signInWithPassword>, report = setError) => {
    setError(null);
    try {
      const session = await signIn();
      await startSession(session);
      toast.success(`Welcome back, ${session.user.firstName}!`);
      router.history.push(getReturnPath());
    } catch (err) {
      report(getMessage(err));
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setIsLoggingIn(true);
    await openSession(() => signInWithPassword(email, password));
    setIsLoggingIn(false);
  };

  const googleLogin = useGoogleLogin({
    onSuccess: async ({ access_token }) => {
      setIsGoogleLoading(true);
      await openSession(() => signInWithGoogle(access_token), setGoogleProblem);
      setIsGoogleLoading(false);
    },
    onError: () => setGoogleProblem("Google sign-in didn't finish. Please try again."),
    onNonOAuthError: () => setGoogleProblem("The Google sign-in window was closed or blocked."),
  });

  const appGoogleLogin = async () => {
    setIsGoogleLoading(true);
    try {
      const proof = await askApp("googleSignIn", null);
      if (proof) await openSession(() => signInWithGoogleProof(proof), setGoogleProblem);
    } catch (err) {
      setGoogleProblem(getMessage(err));
    } finally {
      setIsGoogleLoading(false);
    }
  };

  return (
    <AuthShell
      title="Sign in"
      intro="Welcome back. Pick up where you left off."
      back={{ to: "/", label: "Back to shop" }}
    >
      <GoogleButton
        isLoading={isGoogleLoading}
        problem={googleProblem}
        onClick={() => {
          setError(null);
          setGoogleProblem(null);
          if (isInApp()) void appGoogleLogin();
          else googleLogin();
        }}
      />

      <form method="post" onSubmit={handleSubmit} className="space-y-5">
        <AuthField
          label="Email"
          icon={Mail}
          type="email"
          name="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={setEmail}
          required
        />
        <div>
          <PasswordField
            label="Password"
            icon={Lock}
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={setPassword}
            required
          />
          <div className="flex justify-end">
            <Link
              to="/forgot-password"
              state={{ email: email.trim() } as any}
              className="flex min-h-11 items-center text-sm font-semibold text-accent hover:underline"
            >
              Forgot password?
            </Link>
          </div>
        </div>
        <FormProblem message={error} />
        <button type="submit" disabled={isLoggingIn} className="gold-btn w-full">
          {isLoggingIn ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        New to ReeVibes?{" "}
        <Link to="/register" className="font-semibold text-accent hover:underline">
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
}
