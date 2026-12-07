import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { findAuthorizedInvoice } from "@/lib/access";
import { COMPANY_INFO } from "@/lib/constants";
import { buildEcfXmlDocument, getTipoeCFCode } from "@/lib/invoices";

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const { user, error } = await requireApiAuth("ADMIN");
  if (error) return error;

  const { invoice, error: accessError } = await findAuthorizedInvoice(
    params.id,
    user
  );
  if (accessError || !invoice) return accessError!;

  const { searchParams } = new URL(request.url);
  const creditNoteId = (searchParams.get("creditNoteId") ?? "").trim();

  if (creditNoteId) {
    const cn = invoice.creditNotes.find((item) => item.id === creditNoteId);
    if (!cn) {
      return NextResponse.json(
        { error: "Nota de crédito no encontrada para esta factura." },
        { status: 404 }
      );
    }
    if (cn.ncfType !== "E34") {
      return NextResponse.json(
        {
          error:
            "Solo las notas de crédito electrónicas (E34) generan archivo XML e-CF.",
        },
        { status: 400 }
      );
    }

    const xml =
      cn.xmlContent ||
      buildEcfXmlDocument({
        tipoeCF: "34",
        eNCF: cn.ncf,
        fechaEmision: cn.issueDate,
        fechaVencimientoSecuencia: null,
        tipoPago: invoice.paymentType,
        rncEmisor: invoice.issuerRnc || COMPANY_INFO.rnc,
        razonSocialEmisor: invoice.issuerName || COMPANY_INFO.name,
        direccionEmisor: COMPANY_INFO.address,
        rncComprador: invoice.buyerRncOrCedula,
        razonSocialComprador: invoice.buyerName,
        montoGravado: cn.itbisReturned ? cn.amountWithoutItbis : 0,
        montoExento: cn.itbisReturned ? 0 : cn.amountWithoutItbis,
        totalItbis: cn.itbisAmount,
        montoTotal: cn.totalAmount,
        items: [
          {
            numeroLinea: 1,
            nombre: cn.reason,
            cantidad: 1,
            precioUnitario: cn.amountWithoutItbis,
            taxTreatment: cn.itbisReturned ? "GRAVADO_18" : "EXENTO",
            monto: cn.amountWithoutItbis,
          },
        ],
        referencia: {
          ncfModificado: cn.modifiedNcf,
          fechaNcfModificado: invoice.issueDate,
          codigoModificacion: cn.modificationCode,
          razonModificacion: cn.reason,
        },
      });

    return new NextResponse(xml, {
      status: 200,
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Content-Disposition": `attachment; filename="${cn.ncf}.xml"`,
      },
    });
  }

  if (!invoice.isElectronic) {
    return NextResponse.json(
      {
        error:
          "Los comprobantes serie B (papel/local) no generan archivo XML e-CF.",
      },
      { status: 400 }
    );
  }

  const tipoeCF = getTipoeCFCode(invoice.ncfType);
  if (!tipoeCF) {
    return NextResponse.json(
      { error: "Tipo de e-CF no válido para exportación XML." },
      { status: 400 }
    );
  }

  // N-18: preferir el XML guardado al emitir (es el documento emitido y no
  // debe regenerarse ignorándolo, como ya hacen las notas de crédito).
  const xml =
    invoice.xmlContent ||
    buildEcfXmlDocument({
      tipoeCF,
      eNCF: invoice.ncf,
      fechaEmision: invoice.issueDate,
      fechaVencimientoSecuencia: invoice.sequenceExpiresAt,
      tipoPago: invoice.paymentType,
      fechaLimitePago: invoice.dueDate,
      rncEmisor: invoice.issuerRnc || COMPANY_INFO.rnc,
      razonSocialEmisor: invoice.issuerName || COMPANY_INFO.name,
      direccionEmisor: COMPANY_INFO.address,
      rncComprador: invoice.buyerRncOrCedula,
      razonSocialComprador: invoice.buyerName,
      montoGravado: invoice.subtotalTaxable,
      montoExento: invoice.subtotalExempt,
      totalItbis: invoice.itbisAmount,
      montoTotal: invoice.total,
      isRfce: invoice.isRfce,
      items: invoice.items.map((item) => ({
        numeroLinea: item.lineOrder,
        nombre: item.description,
        cantidad: item.quantity,
        precioUnitario: item.unitPrice,
        taxTreatment: item.taxTreatment,
        monto: item.lineSubtotal,
      })),
    });

  return new NextResponse(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Content-Disposition": `attachment; filename="${invoice.ncf}.xml"`,
    },
  });
}
