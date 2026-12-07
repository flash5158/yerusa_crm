-- Migración manual de índices de rendimiento (OPT-07 / PERF-04).
-- Debe aplicarse con `npx prisma migrate deploy` o `prisma db push` en Railway.
-- NO se ha aplicado en ningún entorno.

-- Client
CREATE INDEX IF NOT EXISTS "Client_assignedToId_updatedAt_idx" ON "Client"("assignedToId", "updatedAt");
CREATE INDEX IF NOT EXISTS "Client_updatedAt_idx" ON "Client"("updatedAt");

-- StageHistory
CREATE INDEX IF NOT EXISTS "StageHistory_createdAt_idx" ON "StageHistory"("createdAt");
CREATE INDEX IF NOT EXISTS "StageHistory_clientId_createdAt_idx" ON "StageHistory"("clientId", "createdAt");

-- Quote
CREATE INDEX IF NOT EXISTS "Quote_issueDate_createdAt_idx" ON "Quote"("issueDate", "createdAt");
CREATE INDEX IF NOT EXISTS "Quote_createdById_idx" ON "Quote"("createdById");
CREATE INDEX IF NOT EXISTS "Quote_clientId_status_idx" ON "Quote"("clientId", "status");

-- Invoice
CREATE INDEX IF NOT EXISTS "Invoice_status_idx" ON "Invoice"("status");
CREATE INDEX IF NOT EXISTS "Invoice_quoteId_idx" ON "Invoice"("quoteId");
CREATE INDEX IF NOT EXISTS "Invoice_sequenceId_idx" ON "Invoice"("sequenceId");
CREATE INDEX IF NOT EXISTS "Invoice_createdById_idx" ON "Invoice"("createdById");
CREATE INDEX IF NOT EXISTS "Invoice_ncfSeries_status_idx" ON "Invoice"("ncfSeries", "status");

-- CreditNote
CREATE INDEX IF NOT EXISTS "CreditNote_sequenceId_idx" ON "CreditNote"("sequenceId");
CREATE INDEX IF NOT EXISTS "CreditNote_ncfType_idx" ON "CreditNote"("ncfType");

-- ChatThread
CREATE INDEX IF NOT EXISTS "ChatThread_sellerId_idx" ON "ChatThread"("sellerId");

-- ChatMessage
CREATE INDEX IF NOT EXISTS "ChatMessage_threadId_senderId_createdAt_idx" ON "ChatMessage"("threadId", "senderId", "createdAt");

-- MoneyMovement
CREATE INDEX IF NOT EXISTS "MoneyMovement_date_createdAt_idx" ON "MoneyMovement"("date", "createdAt");

-- LoginAttempt
CREATE INDEX IF NOT EXISTS "LoginAttempt_blockedUntil_idx" ON "LoginAttempt"("blockedUntil");
CREATE INDEX IF NOT EXISTS "LoginAttempt_firstAttemptAt_idx" ON "LoginAttempt"("firstAttemptAt");
