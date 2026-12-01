import React from "react";
import { requirePageUser } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { AccountView } from "@/components/AccountView";

export const dynamic = "force-dynamic";

export default async function CuentaPage() {
  const user = await requirePageUser();

  return (
    <AppShell user={user}>
      <div className="page-header">
        <div>
          <div className="page-eyebrow">Tu cuenta</div>
          <h1 className="page-title">Mi cuenta</h1>
          <p className="page-subtitle">
            {user.name} · {user.email} ·{" "}
            {user.role === "ADMIN" ? "Administrador" : "Vendedor"}
          </p>
        </div>
      </div>

      <AccountView
        user={{
          name: user.name,
          email: user.email,
          role: user.role,
          avatar: user.avatar ?? null,
        }}
      />
    </AppShell>
  );
}
