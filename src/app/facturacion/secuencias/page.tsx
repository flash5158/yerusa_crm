import React from "react";
import { redirect } from "next/navigation";
import { requirePageUser, sequenceUsageCountSelect } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AppShell } from "@/components/AppShell";
import {
  SequencesManager,
  type SequenceRow,
} from "@/components/SequencesManager";
import { formatNcf } from "@/lib/constants";
import {
  computeSequenceHealth,
  isNeverExpiringNcfType,
} from "@/lib/invoices";

export const dynamic = "force-dynamic";

export default async function SequencesPage() {
  const user = await requirePageUser();
  if (user.role !== "ADMIN") {
    redirect("/");
  }

  const sequencesRaw = await prisma.ncfSequence.findMany({
    orderBy: [{ series: "asc" }, { ncfType: "asc" }, { createdAt: "desc" }],
    include: {
      _count: {
        select: sequenceUsageCountSelect(user),
      },
    },
  });

  const now = new Date();
  const initialSequences: SequenceRow[] = sequencesRaw.map((seq) => {
    const health = computeSequenceHealth(seq, now);
    return {
      id: seq.id,
      series: seq.series,
      ncfType: seq.ncfType,
      description: seq.description,
      rangeStart: seq.rangeStart,
      rangeEnd: seq.rangeEnd,
      nextNumber: seq.nextNumber,
      expiresAt: seq.expiresAt ? seq.expiresAt.toISOString() : null,
      active: seq.active,
      isDemo: seq.isDemo,
      neverExpires: isNeverExpiringNcfType(seq.ncfType),
      nextNcfPreview:
        seq.nextNumber <= seq.rangeEnd
          ? formatNcf(seq.ncfType, seq.nextNumber)
          : null,
      invoicesCount: seq._count.invoices,
      creditNotesCount: seq._count.creditNotes,
      health,
    };
  });

  return (
    <AppShell user={user}>
      <SequencesManager
        initialSequences={initialSequences}
        isAdmin={user.role === "ADMIN"}
      />
    </AppShell>
  );
}
