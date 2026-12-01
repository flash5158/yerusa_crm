import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const ADMIN_EMAIL = "admin@yerusatravelers.do";
const ADMIN_NAME = "Carlos La Hoz (Dirección)";

/**
 * Seed de la versión final (sin datos demo).
 *
 * Crea únicamente la cuenta del administrador (Dirección) si todavía no
 * existe. No borra nada, no crea clientes, cotizaciones, facturas,
 * secuencias ni mensajes de demostración.
 *
 * La contraseña inicial se toma de la variable de entorno
 * ADMIN_INITIAL_PASSWORD, obligatoria y sin valor por defecto: si falta,
 * el seed se niega (fail-closed). Tras el primer inicio de sesión, el
 * administrador debe cambiarla desde /usuarios.
 */
async function main() {
  const initialPassword = process.env.ADMIN_INITIAL_PASSWORD;
  if (!initialPassword) {
    throw new Error(
      "ADMIN_INITIAL_PASSWORD no está definida. Defina una contraseña inicial segura en el entorno y vuelva a ejecutar el seed. El seed no crea usuarios sin ella."
    );
  }

  const existing = await prisma.user.findUnique({
    where: { email: ADMIN_EMAIL },
  });
  if (existing) {
    console.log(
      `El administrador ${ADMIN_EMAIL} ya existe. No se hizo ningún cambio.`
    );
    return;
  }

  const passwordHash = await bcrypt.hash(initialPassword, 10);
  await prisma.user.create({
    data: {
      name: ADMIN_NAME,
      email: ADMIN_EMAIL,
      passwordHash,
      role: "ADMIN",
      active: true,
    },
  });
  console.log(
    `Administrador creado: ${ADMIN_EMAIL}. Cambie la contraseña tras el primer inicio de sesión.`
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
