// Validación de la foto de perfil de "Mi cuenta".
// Reglas propias del avatar (distintas del chat, donde las fotos están
// desactivadas): JPEG, PNG o WebP, máximo 2 MB, magic bytes verificados.

export const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB

export const ALLOWED_AVATAR_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

function hasValidAvatarMagicBytes(buf: Buffer, mime: string): boolean {
  if (buf.length < 12) return false;
  if (mime === "image/jpeg") {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === "image/png") {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    );
  }
  if (mime === "image/webp") {
    return (
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

export type AvatarValidation =
  | { ok: true; imageData: string; imageSize: number }
  | { ok: false; error: string; status: number };

export function validateAvatarBuffer(
  buf: Buffer,
  rawMime: string
): AvatarValidation {
  const mime = rawMime === "image/jpg" ? "image/jpeg" : rawMime.toLowerCase();
  if (!ALLOWED_AVATAR_MIMES.has(mime)) {
    return {
      ok: false,
      error: "Formato de imagen no válido. Usa JPG, PNG o WebP.",
      status: 400,
    };
  }
  if (buf.length === 0) {
    return { ok: false, error: "La imagen está vacía.", status: 400 };
  }
  if (buf.length > MAX_AVATAR_BYTES) {
    return {
      ok: false,
      error: "La foto supera el límite máximo de 2 MB.",
      status: 413,
    };
  }
  if (!hasValidAvatarMagicBytes(buf, mime)) {
    return {
      ok: false,
      error: "El archivo no corresponde a una imagen válida.",
      status: 400,
    };
  }
  return {
    ok: true,
    imageData: `data:${mime};base64,${buf.toString("base64")}`,
    imageSize: buf.length,
  };
}

export function validateAvatarDataUrl(dataUrl: string): AvatarValidation {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(
    dataUrl.trim()
  );
  if (!match) {
    return {
      ok: false,
      error: "La imagen adjunta no tiene un formato válido.",
      status: 400,
    };
  }
  const mime = match[1].toLowerCase();
  const base64Clean = match[2].replace(/\s+/g, "");
  const approxBytes = Math.floor((base64Clean.length * 3) / 4);
  if (approxBytes > MAX_AVATAR_BYTES + 16) {
    return {
      ok: false,
      error: "La foto supera el límite máximo de 2 MB.",
      status: 413,
    };
  }
  const buf = Buffer.from(base64Clean, "base64");
  return validateAvatarBuffer(buf, mime);
}
