import type { Prisma } from "@prisma/client";
import { prisma } from "./db";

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

export const ACTIVITY_ACTION_LABELS: Record<string, string> = {
  STAGE_CHANGED: "Cambio de etapa",
  CLIENT_CREATED: "Cliente registrado",
  CLIENT_UPDATED: "Ficha actualizada",
  CLIENT_DELETED: "Cliente eliminado",
  NOTE_UPDATED: "Bitácora y notas",
  FOLLOWUP_CREATED: "Seguimiento agendado",
  FOLLOWUP_COMPLETED: "Seguimiento completado",
  FOLLOWUP_REOPENED: "Seguimiento reabierto",
  FOLLOWUP_DELETED: "Seguimiento eliminado",
  DOCUMENT_ADDED: "Documento agregado",
  DOCUMENT_DELETED: "Documento eliminado",
  QUOTE_CREATED: "Cotización creada",
  QUOTE_UPDATED: "Cotización actualizada",
  QUOTE_DELETED: "Cotización eliminada",
  QUOTE_CONVERTED: "Cotización convertida",
  INVOICE_CREATED: "Factura emitida",
  INVOICE_SIMULATED: "Envío e-CF simulado",
  INVOICE_VOIDED: "Factura anulada",
  CREDIT_NOTE_CREATED: "Nota de crédito emitida",
  SEQUENCE_CREATED: "Secuencia NCF creada",
  SEQUENCE_UPDATED: "Secuencia NCF actualizada",
  USER_CREATED: "Usuario creado",
  USER_UPDATED: "Usuario editado",
  USER_STATUS_CHANGED: "Estado de usuario",
  USER_PASSWORD_RESET: "Contraseña restablecida",
  CLIENTS_REASSIGNED: "Reasignación de cartera",
  SETTINGS_UPDATED: "Configuración actualizada",
  ACCOUNTING_CREATED: "Movimiento contable registrado",
  ACCOUNTING_UPDATED: "Movimiento contable actualizado",
  ACCOUNTING_DELETED: "Movimiento contable eliminado",
};

export const ACTIVITY_ACTION_BADGE: Record<string, string> = {
  STAGE_CHANGED: "badge-gold",
  CLIENT_CREATED: "badge-info",
  CLIENT_UPDATED: "badge-info",
  CLIENT_DELETED: "badge-danger",
  NOTE_UPDATED: "badge-info",
  FOLLOWUP_CREATED: "badge-gold",
  FOLLOWUP_COMPLETED: "badge-ok",
  FOLLOWUP_REOPENED: "badge-warn",
  FOLLOWUP_DELETED: "badge-warn",
  DOCUMENT_ADDED: "badge-info",
  DOCUMENT_DELETED: "badge-warn",
  QUOTE_CREATED: "badge-info",
  QUOTE_UPDATED: "badge-info",
  QUOTE_DELETED: "badge-warn",
  QUOTE_CONVERTED: "badge-ok",
  INVOICE_CREATED: "badge-ok",
  INVOICE_SIMULATED: "badge-gold",
  INVOICE_VOIDED: "badge-danger",
  CREDIT_NOTE_CREATED: "badge-warn",
  SEQUENCE_CREATED: "badge-info",
  SEQUENCE_UPDATED: "badge-info",
  USER_CREATED: "badge-ok",
  USER_UPDATED: "badge-info",
  USER_STATUS_CHANGED: "badge-warn",
  USER_PASSWORD_RESET: "badge-warn",
  CLIENTS_REASSIGNED: "badge-gold",
  SETTINGS_UPDATED: "badge-info",
  ACCOUNTING_CREATED: "badge-ok",
  ACCOUNTING_UPDATED: "badge-info",
  ACCOUNTING_DELETED: "badge-danger",
};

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
