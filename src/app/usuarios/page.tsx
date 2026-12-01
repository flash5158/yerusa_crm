import { redirect } from "next/navigation";
import { requirePageUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AppShell } from "@/components/AppShell";
import {
  UsersManager,
  type UserManagementRow,
} from "@/components/UsersManager";

export const dynamic = "force-dynamic";

export default async function UsersPage() {
  const user = await requirePageUser();
  if (user.role !== "ADMIN") {
    redirect("/");
  }

  const usersRaw = await prisma.user.findMany({
    orderBy: [{ active: "desc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      sellerCode: true,
      active: true,
      createdAt: true,
      _count: {
        select: {
          clients: true,
          quotes: true,
          invoices: true,
          activityLogs: true,
        },
      },
      activityLogs: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { createdAt: true },
      },
    },
  });

  const initialUsers: UserManagementRow[] = usersRaw.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role === "ADMIN" ? "ADMIN" : "VENDEDOR",
    sellerCode: u.sellerCode,
    active: u.active,
    createdAt: u.createdAt.toISOString(),
    lastActivityAt: u.activityLogs[0]?.createdAt.toISOString() ?? null,
    counts: u._count,
  }));

  return (
    <AppShell user={user}>
      <UsersManager initialUsers={initialUsers} currentUserId={user.id} />
    </AppShell>
  );
}
