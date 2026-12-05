import { PasswordForm } from "@/components/auth/password-form";
import { resetPassword } from "@/lib/auth/actions";
import { AUTH_COPY } from "@/lib/copy";
import { MASTHEAD_HEADING_CLASS } from "@/components/layout/masthead";

// Needs a session (the proxy sends a signed-out visit to /login): the recovery link creates it.
export default function ResetPasswordPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className={MASTHEAD_HEADING_CLASS}>{AUTH_COPY.resetPasswordTitle}</h1>
      <PasswordForm
        action={resetPassword}
        submitLabel={AUTH_COPY.resetPasswordSubmit}
        pendingLabel={AUTH_COPY.resetPasswordPending}
      />
    </div>
  );
}
