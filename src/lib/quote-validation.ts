import {
  birthDateFromAge,
  calculateAgeAtDate,
  isIdentifiedTravelerIndex,
  isLeadTravelerIndex,
  isValidTaxTreatment,
  isValidTravelerCategory,
  isValidTravelerDocType,
  isValidTravelerRelationship,
  joinTravelerFullName,
  parseTravelerAge,
  suggestCategoryFromAge,
  type QuoteItemInput,
} from "./quotes";
import type {
  TravelerCategory,
  TravelerDocType,
  TravelerRelationship,
} from "./constants";

export interface ValidatedTravelerInput {
  fullName: string;
  docType: TravelerDocType;
  docNumber: string | null;
  birthDate: Date | null;
  category: TravelerCategory;
  relationship: TravelerRelationship;
  order: number;
}

export interface ValidateQuoteTravelersOptions {
  referenceDate?: Date | string | null;
}

function parseOptionalNullablePrice(val: unknown): number | null | "INVALID" {
  if (val === undefined || val === null || val === "") return null;
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return "INVALID";
  return num;
}

export function validateQuoteItemsPayload(
  rawItems: unknown[]
): { items: QuoteItemInput[]; error?: never } | { items?: never; error: string } {
  if (rawItems.length === 0) {
    return { error: "Debe agregar al menos una partida a la cotización." };
  }

  const items: QuoteItemInput[] = [];
  for (let i = 0; i < rawItems.length; i++) {
    const raw = rawItems[i] as Record<string, unknown> | null | undefined;
    const description =
      typeof raw?.description === "string" ? raw.description.trim() : "";
    const taxTreatment =
      typeof raw?.taxTreatment === "string"
        ? raw.taxTreatment.trim()
        : "GRAVADO_18";

    if (!description) {
      return { error: `La partida #${i + 1} requiere una descripción.` };
    }
    if (!isValidTaxTreatment(taxTreatment)) {
      return {
        error: `El tratamiento de ITBIS de la partida #${i + 1} no es válido.`,
      };
    }

    const priceAdult = parseOptionalNullablePrice(raw?.priceAdult);
    const priceChild = parseOptionalNullablePrice(raw?.priceChild);
    const priceInfant = parseOptionalNullablePrice(raw?.priceInfant);

    if (
      priceAdult === "INVALID" ||
      priceChild === "INVALID" ||
      priceInfant === "INVALID"
    ) {
      return {
        error: `Las tarifas por categoría de la partida #${i + 1} deben ser números válidos mayores o iguales a cero.`,
      };
    }

    const usesCategory =
      priceAdult !== null || priceChild !== null || priceInfant !== null;

    const quantity = usesCategory ? 1 : Number(raw?.quantity);
    const unitPrice = usesCategory ? 0 : Number(raw?.unitPrice);

    if (!usesCategory && (Number.isNaN(quantity) || quantity <= 0)) {
      return {
        error: `La cantidad de la partida #${i + 1} debe ser mayor que cero.`,
      };
    }
    if (!usesCategory && (Number.isNaN(unitPrice) || unitPrice < 0)) {
      return {
        error: `El precio unitario de la partida #${i + 1} debe ser válido.`,
      };
    }

    const article =
      typeof raw?.article === "string" && raw.article.trim()
        ? raw.article.trim().slice(0, 80)
        : null;

    const serviceDateRes = parseOptionalUtcDate(raw?.serviceDate);
    if (serviceDateRes.error) {
      return {
        error: `La fecha del servicio de la partida #${i + 1} no es válida.`,
      };
    }
    const serviceDate = serviceDateRes.date ?? null;

    const serviceSchedule =
      typeof raw?.serviceSchedule === "string" && raw.serviceSchedule.trim()
        ? raw.serviceSchedule.trim().slice(0, 80)
        : null;

    items.push({
      article,
      description,
      serviceDate,
      serviceSchedule,
      quantity,
      unitPrice,
      priceAdult,
      priceChild,
      priceInfant,
      taxTreatment,
    });
  }

  return { items };
}

export function validateQuoteTravelersPayload(
  rawTravelers: unknown[],
  options?: ValidateQuoteTravelersOptions
):
  | { travelers: ValidatedTravelerInput[]; error?: never }
  | { travelers?: never; error: string } {
  if (rawTravelers.length === 0) {
    return {
      error: "Debe registrar al menos un viajero en la cotización.",
    };
  }

  const refDate = options?.referenceDate ?? new Date();
  const travelers: ValidatedTravelerInput[] = [];
  const seenDocs = new Set<string>();

  for (let i = 0; i < rawTravelers.length; i++) {
    const raw = rawTravelers[i] as Record<string, unknown> | null | undefined;
    const isLead = isLeadTravelerIndex(i);
    const isIdentified = isIdentifiedTravelerIndex(i);

    let fullName = "";
    if (raw?.firstName !== undefined || raw?.lastName !== undefined) {
      const firstName =
        typeof raw?.firstName === "string" ? raw.firstName.trim() : "";
      const lastName =
        typeof raw?.lastName === "string" ? raw.lastName.trim() : "";
      if (!firstName) {
        return { error: `El viajero #${i + 1} requiere nombre.` };
      }
      if (!lastName) {
        return { error: `El viajero #${i + 1} requiere apellido.` };
      }
      fullName = joinTravelerFullName(firstName, lastName);
    } else {
      fullName =
        typeof raw?.fullName === "string"
          ? raw.fullName.trim().replace(/\s+/g, " ")
          : "";
      const tokens = fullName ? fullName.split(" ") : [];
      if (tokens.length < 2) {
        return { error: `El viajero #${i + 1} requiere nombre y apellido.` };
      }
    }

    let birthDate: Date | null = null;
    if (
      isIdentified &&
      typeof raw?.birthDate === "string" &&
      raw.birthDate.trim()
    ) {
      const rawDate = raw.birthDate.trim();
      const parsed = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
        ? new Date(`${rawDate}T00:00:00.000Z`)
        : new Date(rawDate);
      if (Number.isNaN(parsed.getTime())) {
        return {
          error: `La fecha de nacimiento del viajero #${i + 1} no es válida.`,
        };
      }
      if (parsed.getTime() > Date.now() + 24 * 60 * 60 * 1000) {
        return {
          error: `La fecha de nacimiento del viajero #${i + 1} no puede ser futura.`,
        };
      }
      birthDate = parsed;
    }

    const hasRawAge =
      raw?.age !== undefined &&
      raw?.age !== null &&
      String(raw.age).trim() !== "";

    let age: number;
    if (hasRawAge) {
      const parsedAge = parseTravelerAge(raw?.age);
      if (parsedAge === null) {
        return {
          error: `La edad del viajero #${i + 1} debe ser un número entero entre 0 y 120.`,
        };
      }
      age = parsedAge;
      if (birthDate === null || calculateAgeAtDate(birthDate, refDate) !== age) {
        birthDate = birthDateFromAge(age, refDate);
      }
    } else if (birthDate !== null) {
      const computedAge = calculateAgeAtDate(birthDate, refDate);
      if (computedAge === null || computedAge < 0 || computedAge > 120) {
        return {
          error: `La edad del viajero #${i + 1} no es válida.`,
        };
      }
      age = computedAge;
    } else {
      return {
        error: `El viajero #${i + 1} requiere indicar la edad.`,
      };
    }

    let docType: TravelerDocType = "CEDULA";
    let docNumber: string | null = null;

    if (isIdentified) {
      const docTypeRaw =
        typeof raw?.docType === "string" && raw.docType.trim()
          ? raw.docType.trim().toUpperCase()
          : "CEDULA";
      if (!isValidTravelerDocType(docTypeRaw)) {
        return {
          error: `El tipo de documento del viajero #${i + 1} debe ser CEDULA o PASAPORTE.`,
        };
      }
      docType = docTypeRaw;

      docNumber =
        typeof raw?.docNumber === "string" && raw.docNumber.trim()
          ? raw.docNumber.trim()
          : null;

      if (isLead && !docNumber) {
        return {
          error:
            "El primer viajero (líder del grupo) requiere número de documento (cédula o pasaporte).",
        };
      }

      if (docNumber) {
        const normalized = `${docType}:${docNumber
          .replace(/[\s-]+/g, "")
          .toUpperCase()}`;
        if (seenDocs.has(normalized)) {
          return {
            error: `Documento duplicado dentro de la cotización: ${docType} ${docNumber}. Cada viajero debe tener un documento único.`,
          };
        }
        seenDocs.add(normalized);
      }
    }

    let category: TravelerCategory = suggestCategoryFromAge(age);
    if (
      isIdentified &&
      typeof raw?.category === "string" &&
      raw.category.trim()
    ) {
      const categoryRaw = raw.category.trim().toUpperCase();
      if (!isValidTravelerCategory(categoryRaw)) {
        return {
          error: `La categoría del viajero #${i + 1} debe ser ADULTO, NINO o INFANTE.`,
        };
      }
      category = categoryRaw;
    }

    let relationship: TravelerRelationship = isLead ? "TITULAR" : "OTRO";
    if (
      isIdentified &&
      typeof raw?.relationship === "string" &&
      raw.relationship.trim()
    ) {
      const relRaw = raw.relationship.trim().toUpperCase();
      if (!isValidTravelerRelationship(relRaw)) {
        return {
          error: `El parentesco del viajero #${i + 1} no es válido.`,
        };
      }
      relationship = relRaw;
    }

    const orderNum =
      typeof raw?.order === "number" &&
      Number.isInteger(raw.order) &&
      raw.order > 0
        ? raw.order
        : i + 1;

    travelers.push({
      fullName,
      docType,
      docNumber,
      birthDate,
      category,
      relationship,
      order: orderNum,
    });
  }

  return { travelers };
}

export function parseOptionalUtcDate(
  raw: unknown
): { date: Date | null; error?: never } | { date?: never; error: string } {
  if (raw === undefined || raw === null || raw === "") {
    return { date: null };
  }
  if (typeof raw !== "string") {
    return { error: "Fecha inválida." };
  }
  const trimmed = raw.trim();
  if (!trimmed) return { date: null };
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? new Date(`${trimmed}T00:00:00.000Z`)
    : new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return { error: "La fecha indicada no es válida." };
  }
  return { date: parsed };
}
