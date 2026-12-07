import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
export {
  ACTIVITY_ACTION_LABELS,
  ACTIVITY_ACTION_BADGE,
} from "./activity-labels";

export type ActivityAction =
  | "STAGE_CHANGED"
  | "CLIENT_CREATED"
  | "CLIENT_UPDATED"
  | "CLIENT_DELETED"
  | "NOTE_UPDATED"
  | "FOLLOWUP_CREATED"
  | "FOLLOWUP_COMPLETED"
  | "FOLLOWUP_REOPENED"
  | "FOLLOWUP_DELETED"
  | "DOCUMENT_ADDED"
  | "DOCUMENT_DELETED"
  | "QUOTE_CREATED"
  | "QUOTE_UPDATED"
  | "QUOTE_DELETED"
  | "QUOTE_CONVERTED"
  | "INVOICE_CREATED"
  | "INVOICE_SIMULATED"
  | "INVOICE_VOIDED"
  | "CREDIT_NOTE_CREATED"
  | "SEQUENCE_CREATED"
  | "SEQUENCE_UPDATED"
  | "SEQUENCE_DELETED"
  | "USER_CREATED"
  | "USER_UPDATED"
  | "USER_STATUS_CHANGED"
  | "USER_PASSWORD_RESET"
  | "CLIENTS_REASSIGNED"
  | "SETTINGS_UPDATED"
  | "ACCOUNTING_CREATED"
  | "ACCOUNTING_UPDATED"
  | "ACCOUNTING_DELETED";

export type ActivityEntityType =
  | "CLIENT"
  | "FOLLOWUP"
  | "DOCUMENT"
  | "QUOTE"
  | "INVOICE"
  | "CREDIT_NOTE"
  | "SEQUENCE"
  | "USER"
  | "SETTING"
  | "MONEY_MOVEMENT";

interface RecordActivityInput {
  actorId: string;
  action: ActivityAction;
  entityType: ActivityEntityType;
  entityId?: string | null;
  clientId?: string | null;
  detail: string;
  metadata?: Record<string, unknown> | null;
  tx?: Prisma.TransactionClient;
}

export async function recordActivity({
  actorId,
  action,
  entityType,
  entityId,
  clientId,
  detail,
  metadata,
  tx,
}: RecordActivityInput) {
  const client = tx ?? prisma;
  return client.activityLog.create({
    data: {
      actorId,
      action,
      entityType,
      entityId: entityId ?? null,
      clientId: clientId ?? null,
      detail,
      metadata: metadata ? JSON.stringify(metadata) : null,
    },
  });
}
