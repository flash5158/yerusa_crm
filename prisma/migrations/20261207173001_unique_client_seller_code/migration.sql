-- N-06/N-22: unicidad real en base de datos para clientes (email,
-- rncOrCedula) y código de vendedor (User.sellerCode). La app ya rechaza
-- duplicados con 409, pero sin índice único quedaba una ventana de carrera
-- entre la lectura y la escritura. Los campos son anulables y en Postgres
-- un índice único admite varios NULL, así que los clientes sin email o sin
-- RNC/cédula y los usuarios sin sellerCode no se ven afectados.
--
-- DUPLICADOS EXISTENTES: el bloque DO comprueba antes de crear los índices.
-- Si hay duplicados, la migración FALLA con un mensaje claro y NO borra ni
-- modifica ningún dato: hay que resolver los duplicados a mano y reintentar.
-- La comprobación usa la misma normalización que la app (email en
-- minúsculas, RNC/cédula solo dígitos), más estricta que el índice en sí.
-- En producción (7-dic-2026) hay 0 clientes, así que no debe haber conflicto.

DO $$
DECLARE
  dup_email TEXT;
  dup_rnc TEXT;
  dup_code TEXT;
BEGIN
  SELECT lower("email") INTO dup_email
  FROM "Client"
  WHERE "email" IS NOT NULL
  GROUP BY lower("email")
  HAVING COUNT(*) > 1
  LIMIT 1;
  IF dup_email IS NOT NULL THEN
    RAISE EXCEPTION 'Migración bloqueada: hay clientes duplicados con el mismo email (%). Resuelve los duplicados antes de aplicar esta migración; no se borró ningún dato.', dup_email;
  END IF;

  SELECT regexp_replace("rncOrCedula", '[^0-9]', '', 'g') INTO dup_rnc
  FROM "Client"
  WHERE "rncOrCedula" IS NOT NULL
  GROUP BY regexp_replace("rncOrCedula", '[^0-9]', '', 'g')
  HAVING COUNT(*) > 1
  LIMIT 1;
  IF dup_rnc IS NOT NULL THEN
    RAISE EXCEPTION 'Migración bloqueada: hay clientes duplicados con el mismo RNC o cédula (%). Resuelve los duplicados antes de aplicar esta migración; no se borró ningún dato.', dup_rnc;
  END IF;

  SELECT "sellerCode" INTO dup_code
  FROM "User"
  WHERE "sellerCode" IS NOT NULL
  GROUP BY "sellerCode"
  HAVING COUNT(*) > 1
  LIMIT 1;
  IF dup_code IS NOT NULL THEN
    RAISE EXCEPTION 'Migración bloqueada: hay usuarios duplicados con el mismo código de vendedor (%). Resuelve los duplicados antes de aplicar esta migración; no se borró ningún dato.', dup_code;
  END IF;
END $$;

CREATE UNIQUE INDEX "Client_email_key" ON "Client"("email");
CREATE UNIQUE INDEX "Client_rncOrCedula_key" ON "Client"("rncOrCedula");
CREATE UNIQUE INDEX "User_sellerCode_key" ON "User"("sellerCode");
