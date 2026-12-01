import { requirePageUser } from "@/lib/auth";
import { getDashboardSummary } from "@/lib/dashboard";
import { AppShell } from "@/components/AppShell";
import { DashboardView } from "@/components/DashboardView";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await requirePageUser();

  const summary = await getDashboardSummary(user);

  return (
    <AppShell user={user}>
      <DashboardView user={user} summary={summary} />
    </AppShell>
  );
}
