import { SuccessTick } from "@/components/motion/SuccessTick";
import { onlyLetters } from "@/lib/names";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useGoogleLogin } from "@react-oauth/google";
import { CheckCircle2, Lock, Mail, User as UserIcon } from "@/components/icons";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { AuthField, FormProblem, GoogleButton, PasswordField } from "@/components/auth/AuthFields";
import { GoogleSignIn } from "@/components/auth/GoogleSignIn";
import { AuthShell } from "@/components/auth/AuthShell";
import { EmailCodeDialog } from "@/components/auth/EmailCodeDialog";
import { PasswordChecklist } from "@/components/auth/PasswordChecklist";
import { createAccount, sendEmailCode, signInWithGoogle, signInWithGoogleProof, verifyEmailCode, type AuthSession } from "@/lib/auth-session";
import { askApp, isInApp } from "@/lib/native-app";
import { getPasswordError, PASSWORD_MAX_LENGTH } from "@/lib/password-rules";
import { usePortal } from "@/lib/portal-state";
import { getReturnPath } from "@/lib/return-path";

export const Route = createFileRoute("/_shop/register")({
  head: () => ({ meta: [{ title: "Create Account — ReeVibes" }] }),
  component: () => (
    <GoogleSignIn>
      <ShopRegisterPage />
    </GoogleSignIn>
  ),
});

function ShopRegisterPage() {
  const { startSession } = usePortal();
  const router = useRouter();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [verification, setVerification] = useState<{ email: string; token: string } | null>(null);
  const emailVerified = verification !== null && verification.email === email;
  
  // OTP Modal & Resend states
  const [showOtpModal, setShowOtpModal] = useState(false);
  const [otp, setOtp] = useState("");
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [otpStatus, setOtpStatus] = useState<"idle" | "success" | "invalid" | "expired">("idle");
  const [otpMessage, setOtpMessage] = useState("");
  const [resendCountdown, setResendCountdown] = useState(0);

  const [emailProblem, setEmailProblem] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const closeOtpModal = useCallback(() => setShowOtpModal(false), []);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [googleProblem, setGoogleProblem] = useState<string | null>(null);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  // Resend Countdown Timer
  useEffect(() => {
    if (resendCountdown > 0) {
      const timer = setTimeout(() => {
        setResendCountdown(resendCountdown - 1);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [resendCountdown]);

  const handleVerifyClick = async () => {
    if (!email || !email.includes("@")) {
      setEmailProblem("Enter a valid email address first.");
      return;
    }

    setError(null);
    setEmailProblem(null);
    setIsSendingOtp(true);
    try {
      await sendEmailCode(email, "SIGNUP");
      setOtp("");
      setOtpStatus("idle");
      setOtpMessage("");
      setShowOtpModal(true);
      setResendCountdown(30);
      toast.success("Code sent to your email.");
    } catch (err: any) {
      setError(err.message);
      toast.error(err.message);
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCountdown > 0) return;
    setIsSendingOtp(true);
    setOtpStatus("idle");
    setOtpMessage("");
    try {
      await sendEmailCode(email, "SIGNUP");
      setResendCountdown(30);
      toast.success("New code sent.");
    } catch (err: any) {
      setOtpStatus("invalid");
      setOtpMessage(err.message);
      toast.error(err.message);
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleOtpVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.length !== 6 || isNaN(Number(otp))) {
      toast.error("Enter the 6-digit code.");
      return;
    }
    setIsVerifyingOtp(true);
    try {
      const token = await verifyEmailCode(email, otp);
      setOtpStatus("success");
      setVerification({ email, token });
      setTimeout(() => {
        setShowOtpModal(false);
      }, 1500);
      toast.success("Email verified successfully!");
    } catch (err: any) {
      setOtpStatus(err.message.toLowerCase().includes("expired") ? "expired" : "invalid");
      setOtpMessage(err.message);
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName) {
      toast.error("Please enter your Full Name.");
      return;
    }
    if (!verification || !emailVerified) {
      setEmailProblem("Verify your email to create the account.");
      return;
    }
    const passwordError = getPasswordError(password, confirmPassword);
    if (passwordError) {
      setError(passwordError);
      return;
    }

    setError(null);
    setIsCreating(true);
    try {
      await startSession(
        await createAccount({ name: fullName, email, password, verificationToken: verification.token }),
      );
      setSuccess(true);
      toast.success("Account registered successfully!");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsCreating(false);
    }
  };

  /** `open` answers null when the customer closed Google's account list. */
  const openGoogleSession = async (open: () => Promise<AuthSession | null>) => {
    setError(null);
    setIsGoogleLoading(true);
    try {
      const session = await open();
      if (!session) return;
      await startSession(session);
      toast.success(`Welcome, ${session.user.firstName}! Signed in with Google.`);
      router.history.push(getReturnPath());
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong. Please try again.";
      setGoogleProblem(message);
      toast.error(message);
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const appGoogleLogin = () =>
    openGoogleSession(async () => {
      const proof = await askApp("googleSignIn", null);
      return proof ? signInWithGoogleProof(proof) : null;
    });

  const googleLogin = useGoogleLogin({
    onSuccess: ({ access_token }) => openGoogleSession(() => signInWithGoogle(access_token)),
    onError: () => setGoogleProblem("Google sign-in didn't finish. Please try again."),
    onNonOAuthError: () => setGoogleProblem("The Google sign-in window was closed or blocked."),
  });

  if (success) {
    return (
      <AuthShell title="You're in" intro="Your account is ready. We've sent a welcome email." back={null}>
        <SuccessTick className="h-14 w-14 text-gold" />
        <button type="button" onClick={() => router.history.push(getReturnPath())} className="gold-btn w-full">
          Continue shopping
        </button>
      </AuthShell>
    );
  }

  const passwordsDiffer = confirmPassword.length > 0 && password !== confirmPassword;

  return (
    <AuthShell
      title="Create account"
      intro="Save pieces you love, track orders and check out faster."
      back={{ to: "/", label: "Back to shop" }}
    >
      {showOtpModal && (
        <EmailCodeDialog
          email={email}
          code={otp}
          onCodeChange={setOtp}
          isVerified={otpStatus === "success"}
          isChecking={isVerifyingOtp}
          isSending={isSendingOtp}
          problem={otpMessage}
          secondsUntilResend={resendCountdown}
          onSubmit={handleOtpVerify}
          onResend={handleResendOtp}
          onClose={closeOtpModal}
        />
      )}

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

      <form method="post" onSubmit={handleRegisterSubmit} className="space-y-5">
        <AuthField
          label="Full name"
          icon={UserIcon}
          type="text"
          name="name"
          autoComplete="name"
          value={fullName}
          onChange={(typed) => setFullName(onlyLetters(typed))}
          required
        />
        <AuthField
          label="Email"
          icon={Mail}
          type="email"
          name="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(value) => {
            setEmail(value);
            setEmailProblem(null);
          }}
          problem={emailProblem}
          required
          end={
            emailVerified ? (
              <span className="flex items-center gap-1.5 px-3 text-sm font-semibold text-emerald-500">
                <CheckCircle2 className="h-4 w-4" /> Verified
              </span>
            ) : (
              <button
                type="button"
                onClick={handleVerifyClick}
                disabled={isSendingOtp}
                className="h-10 cursor-pointer rounded-xl bg-gold/15 px-4 text-sm font-semibold text-gold transition-colors hover:bg-gold/25 disabled:opacity-50"
              >
                {isSendingOtp ? "Sending…" : "Verify"}
              </button>
            )
          }
        />
        <div>
          <PasswordField
            label="Password"
            icon={Lock}
            name="new-password"
            autoComplete="new-password"
            maxLength={PASSWORD_MAX_LENGTH}
            value={password}
            onChange={setPassword}
            required
          />
          <PasswordChecklist password={password} />
        </div>
        <PasswordField
          label="Confirm password"
          icon={Lock}
          name="confirm-password"
          autoComplete="new-password"
          maxLength={PASSWORD_MAX_LENGTH}
          value={confirmPassword}
          onChange={setConfirmPassword}
          problem={passwordsDiffer ? "Passwords do not match" : null}
          required
        />
        <FormProblem message={error} />
        <button type="submit" disabled={isCreating} className="gold-btn w-full">
          {isCreating ? "Creating account…" : "Create account"}
        </button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link to="/login" className="font-semibold text-accent hover:underline">
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}
