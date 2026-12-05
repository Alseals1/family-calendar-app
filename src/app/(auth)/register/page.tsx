import Link from "next/link";
import { RegisterForm } from "@/components/auth/register-form";
import { LOGIN_PATH, safeNextPath } from "@/lib/auth/redirects";
import { AUTH_COPY } from "@/lib/copy";
import { MASTHEAD_HEADING_CLASS } from "@/components/layout/masthead";

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const { next: rawNext } = await searchParams;
  // Only an invite page is a valid return path; anything else is dropped here and again in register.
  const next = safeNextPath(typeof rawNext === "string" ? rawNext : null);
  const loginHref = next ? `${LOGIN_PATH}?next=${encodeURIComponent(next)}` : LOGIN_PATH;
  return (
    <div className="flex flex-col gap-4">
      <h1 className={MASTHEAD_HEADING_CLASS}>{AUTH_COPY.registerTitle}</h1>
      <RegisterForm next={next} />
      <p className="text-center text-sm text-muted-foreground">
        {AUTH_COPY.haveAccount}{" "}
        <Link href={loginHref} className="font-medium text-foreground underline underline-offset-4">
          {AUTH_COPY.loginTitle}
        </Link>
      </p>
    </div>
  );
}
