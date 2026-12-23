import type { Metadata } from "next";
import { DisplayScreen } from "@/components/display/display-screen";
import { DisplayUnavailable } from "@/components/display/display-unavailable";
import { APP_NAME, DISPLAY_COPY } from "@/lib/copy";
import { isDisplayToken } from "@/lib/display/token";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `${DISPLAY_COPY.title} · ${APP_NAME}`,
  robots: { index: false, follow: false },
};

// The wall display of a display link (T34, D-35). Public: the token is the credential. No data is
// loaded here, because "today" depends on the tablet's time zone; the screen asks ./snapshot for it.
export default async function DisplayPage({ params }: PageProps<"/display/[token]">) {
  const { token } = await params;
  return isDisplayToken(token) ? <DisplayScreen token={token} /> : <DisplayUnavailable />;
}
