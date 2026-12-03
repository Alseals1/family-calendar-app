import { House } from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { NAV_COPY, SHELL_COPY } from "@/lib/copy";

// Stub: T16 builds Home.
export default function HomePage() {
  return (
    <>
      <PageHeader title={NAV_COPY.home} />
      <EmptyState icon={House} title={SHELL_COPY.comingSoonTitle} body={SHELL_COPY.homeEmptyBody} />
    </>
  );
}
