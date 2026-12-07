-- N-19: conservar en InvoiceItem los campos estructurados de la partida
-- (article, serviceDate, serviceSchedule) que la conversión de cotización
-- a factura hoy incrusta en `description` y pierde como dato estructurado.
-- Aditiva: las tres columnas nuevas son anulables; no toca ni borra ningún
-- dato existente. Las filas ya creadas quedan con NULL en los tres campos
-- (su `description` sigue conteniendo el texto completo, sin cambios).
-- La conversión (convertQuoteLinesForInvoice) y la creación manual de
-- facturas rellenan las columnas a partir de ahora.

ALTER TABLE "InvoiceItem" ADD COLUMN "article" TEXT;
ALTER TABLE "InvoiceItem" ADD COLUMN "serviceDate" TIMESTAMP(3);
ALTER TABLE "InvoiceItem" ADD COLUMN "serviceSchedule" TEXT;
