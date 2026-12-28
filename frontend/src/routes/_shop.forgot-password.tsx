import { SuccessTick } from "@/components/motion/SuccessTick";
import { createFileRoute, useNavigate, useRouterState } from "@tanstack/react-router";
import { Lock, Mail } from "@/components/icons";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { AuthField, FormProblem, PasswordField } from "@/components/auth/AuthFields";
import { AuthShell } from "@/components/auth/AuthShell";
import { EmailCodeDialog } from "@/components/auth/EmailCodeDialog";
import { PasswordChecklist } from "@/components/auth/PasswordChecklist";
import { apiPost, requestPasswordReset, verifyEmailCode } from "@/lib/auth-session";
import { getPasswordError, PASSWORD_MAX_LENGTH } from "@/lib/password-rules";

const forgotPasswordSearchSchema = z.object({
  email: z.string().optional(),
});

export const Route = createFileRoute("/_shop/forgot-password")({
  validateSearch: (search) => forgotPasswordSearchSchema.parse(search),
  head: () => ({ meta: [{ title: "Forgot Password — ReeVibes" }] }),
  component: ShopForgotPasswordPage,
});

function ShopForgotPasswordPage() {
  const navigate = useNavigate();
  const search = Route.useSearch();
  // The sign-in page hands over the typed email in history state, so it never shows in the address.
  const handedOverEmail = useRouterState({ select: (s) => (s.location.state as { email?: string }).email });
  const givenEmail = handedOverEmail || search?.email || "";

  const [email, setEmail] = useState(givenEmail);

  useEffect(() => {
    if (givenEmail) {
      setEmail(givenEmail);
    }
  }, [givenEmail]);
  const [step, setStep] = useState<"email" | "reset">("email");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const closeOtpModal = useCallback(() => setShowOtpModal(false), []);
  
  // OTP Modal & Floating Alert states
  const [showOtpModal, setShowOtpModal] = useState(false);
  const [otp, setOtp] = useState("");
  const [verificationToken, setVerificationToken] = useState("");
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [otpStatus, setOtpStatus] = useState<"idle" | "success" | "invalid" | "expired">("idle");
  const [otpMessage, setOtpMessage] = useState("");
  const [resendCountdown, setResendCountdown] = useState(0);

  const [isResetting, setIsResetting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Resend Countdown Timer
  useEffect(() => {
    if (resendCountdown > 0) {
      const timer = setTimeout(() => {
        setResendCountdown(resendCountdown - 1);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [resendCountdown]);

  const handleRequestResetClick = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !email.includes("@")) {
      toast.error("Please enter a valid email address.");
      return;
    }
    setError(null);
    setIsSendingOtp(true);
    try {
      await requestPasswordReset(email);
      setOtp("");
      setOtpStatus("idle");
      setOtpMessage("");
      setShowOtpModal(true);
      setResendCountdown(30);
      toast.success("If this email has an account, a code is on its way.");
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
      await requestPasswordReset(email);
      setResendCountdown(30);
      toast.success("If this email has an account, a new code is on its way.");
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
      setVerificationToken(await verifyEmailCode(email, otp));
      setOtpStatus("success");
      setTimeout(() => {
        setShowOtpModal(false);
        setStep("reset");
      }, 1500);
      toast.success("Email verified. Choose a new password.");
    } catch (err: any) {
      setOtpStatus(err.message.toLowerCase().includes("expired") ? "expired" : "invalid");
      setOtpMessage(err.message);
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const passwordError = getPasswordError(password, confirmPassword);
    if (passwordError) {
      setError(passwordError);
      return;
    }

    setIsResetting(true);
    try {
      await apiPost("/api/auth/reset-password", { email, password, confirmPassword, verificationToken });

      setSuccess(true);
      toast.success("Password updated successfully.");
      setTimeout(() => {
        navigate({ to: "/login" });
      }, 2500);
    } catch (err: any) {
      setError(err.message);
      // The one-time proof can expire while the form is open; the typed password is kept.
      if (/verif/i.test(err.message)) setStep("email");
    } finally {
      setIsResetting(false);
    }
  };

  if (success) {
    return (
      <AuthShell title="Password updated" intro="Taking you to sign in…" back={null}>
        <SuccessTick className="h-14 w-14 text-gold" />
      </AuthShell>
    );
  }

  const back = { to: "/login", label: "Back to sign in" } as const;

  if (step === "email") {
    return (
      <AuthShell
        title="Recover password"
        intro="Enter the email you registered with and we'll send a code to confirm it's you."
        back={back}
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
        <form method="post" onSubmit={handleRequestResetClick} className="space-y-5">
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
          <FormProblem message={error} />
          <button type="submit" disabled={isSendingOtp} className="gold-btn w-full">
            {isSendingOtp ? "Sending…" : "Send code"}
          </button>
        </form>
      </AuthShell>
    );
  }

  const passwordsDiffer = confirmPassword.length > 0 && password !== confirmPassword;

  return (
    <AuthShell title="New password" intro={`Choose a new password for ${email}.`} back={back}>
      <form method="post" onSubmit={handleResetSubmit} className="space-y-5">
        <div>
          <PasswordField
            label="New password"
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
        <button type="submit" disabled={isResetting} className="gold-btn w-full">
          {isResetting ? "Updating…" : "Update password"}
        </button>
      </form>
    </AuthShell>
  );
}
