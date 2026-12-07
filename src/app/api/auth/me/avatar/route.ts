import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  MAX_AVATAR_BYTES,
  validateAvatarBuffer,
  validateAvatarDataUrl,
} from "@/lib/avatar";

// POST /api/auth/me/avatar — el usuario sube SU propia foto de perfil.
// Acepta multipart (campo `photo` o `file`) o JSON { imageData, imageName }.
// También acepta JSON { remove: true } para quitarla.
// Reglas: JPG, PNG o WebP, máximo 2 MB, magic bytes verificados.
export async function POST(request: Request) {
  const { user, error } = await requireApiAuth();
  if (error || !user) return error!;

  // SEC-07: rechazar cuerpos enormes antes de leerlos en memoria. 3 MB
  // cubre una foto de 2 MB en base64 (~2,7 MB) más el envoltorio JSON.
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > 3 * 1024 * 1024) {
    return NextResponse.json(
      { error: "La foto supera el límite máximo de 2 MB." },
      { status: 413 }
    );
  }

  const contentType = request.headers.get("content-type") ?? "";

  if (contentType.includes("multipart/form-data")) {
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return NextResponse.json(
        { error: "No se pudo leer el archivo adjunto." },
        { status: 400 }
      );
    }
    const fileEntry = form.get("photo") ?? form.get("file");
    if (!fileEntry || typeof fileEntry === "string") {
      return NextResponse.json(
        { error: "Adjunta una foto para actualizar tu perfil." },
        { status: 400 }
      );
    }
    if (fileEntry.size === 0) {
      return NextResponse.json(
        { error: "La imagen está vacía." },
        { status: 400 }
      );
    }
    if (fileEntry.size > MAX_AVATAR_BYTES) {
      return NextResponse.json(
        { error: "La foto supera el límite máximo de 2 MB." },
        { status: 413 }
      );
    }
    const buf = Buffer.from(await fileEntry.arrayBuffer());
    const validated = validateAvatarBuffer(buf, fileEntry.type || "");
    if (!validated.ok) {
      return NextResponse.json(
        { error: validated.error },
        { status: validated.status }
      );
    }
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { avatar: validated.imageData },
      select: { avatar: true },
    });
    return NextResponse.json({ ok: true, avatar: updated.avatar });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "El cuerpo de la petición no es JSON válido." },
      { status: 400 }
    );
  }

  const payload = (body ?? {}) as Record<string, unknown>;

  if (payload.remove === true) {
    await prisma.user.update({
      where: { id: user.id },
      data: { avatar: null },
    });
    return NextResponse.json({ ok: true, avatar: null });
  }

  const imageData =
    typeof payload.imageData === "string" ? payload.imageData : "";
  if (!imageData.trim()) {
    return NextResponse.json(
      { error: "Adjunta una foto para actualizar tu perfil." },
      { status: 400 }
    );
  }
  const validated = validateAvatarDataUrl(imageData);
  if (!validated.ok) {
    return NextResponse.json(
      { error: validated.error },
      { status: validated.status }
    );
  }
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { avatar: validated.imageData },
    select: { avatar: true },
  });
  return NextResponse.json({ ok: true, avatar: updated.avatar });
}

// DELETE /api/auth/me/avatar — quita la foto y vuelve a las iniciales.
export async function DELETE() {
  const { user, error } = await requireApiAuth();
  if (error || !user) return error!;

  await prisma.user.update({
    where: { id: user.id },
    data: { avatar: null },
  });
  return NextResponse.json({ ok: true, avatar: null });
}
