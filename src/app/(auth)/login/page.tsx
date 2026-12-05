import Link from "next/link";
import { LoginForm } from "@/components/auth/login-form";
import {
  confirmErrorMessage,
  FORGOT_PASSWORD_PATH,
  loginNoticeMessage,
  REGISTER_PATH,
  safeNextPath,
} from "@/lib/auth/redirects";
import { AUTH_COPY } from "@/lib/copy";
import { MASTHEAD_HEADING_CLASS } from "@/components/layout/masthead";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error, reset, next: rawNext } = await searchParams;
  // Only an invite page is a valid return path; anything else is dropped here and again in logIn.
  const next = safeNextPath(typeof rawNext === "string" ? rawNext : null);
  const registerHref = next ? `${REGISTER_PATH}?next=${encodeURIComponent(next)}` : REGISTER_PATH;
  const confirmError = confirmErrorMessage(typeof error === "string" ? error : undefined);
  const notice = loginNoticeMessage(typeof reset === "string" ? reset : undefined);

  return (
    <div className="flex flex-col gap-4">
      <h1 className={MASTHEAD_HEADING_CLASS}>{AUTH_COPY.loginTitle}</h1>
      {confirmError ? (
        <p role="alert" className="text-sm text-destructive">
          {confirmError}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="text-sm text-muted-foreground">
          {notice}
        </p>
      ) : null}
      <LoginForm next={next} />
      <p className="text-center text-sm">
        <Link href={FORGOT_PASSWORD_PATH} className="font-medium text-foreground underline underline-offset-4">
          {AUTH_COPY.forgotPasswordLink}
        </Link>
      </p>
      <p className="text-center text-sm text-muted-foreground">
        {AUTH_COPY.noAccount}{" "}
        <Link href={registerHref} className="font-medium text-foreground underline underline-offset-4">
          {AUTH_COPY.registerTitle}
        </Link>
      </p>
    </div>
  );
}
