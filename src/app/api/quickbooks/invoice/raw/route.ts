import { getSupabaseAdmin } from "@/features/quickbooks-integration/invoice/createInvoice";
import { readRawQboInvoice } from "@/features/quickbooks-integration/invoice/qboInvoiceApi";
import { requireActiveUser } from "@/features/userAccess/logic/requireActiveUser";
import { NextRequest, NextResponse } from "next/server";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status });

// A debugging address with no button or link anywhere in the app: open /api/quickbooks/invoice/raw
// ?eventId=<quote id> in the browser to see the quote's invoice exactly as QuickBooks sends it, and
// which QuickBooks environment the server asked. Any signed-in person with an active account may
// open it, whatever the role (the product owner's decision). The link is read with the service role
// and nothing is written.
export async function GET(req: NextRequest) {
  try {
    await requireActiveUser();

    const eventId = req.nextUrl.searchParams.get("eventId");
    if (!eventId || !UUID_RE.test(eventId)) {
      return json({ error: "Missing or invalid eventId" }, 400);
    }

    const supabase = getSupabaseAdmin();
    const { data: event, error } = await supabase
      .from("Events")
      .select("id, qbo_invoice_id, sales_office_uuid")
      .eq("id", eventId)
      .maybeSingle();
    if (error) throw new Error(`Failed to read the quote: ${error.message}`);
    if (!event) return json({ error: "Quote not found." }, 404);
    if (!event.qbo_invoice_id) {
      return json({ error: "This quote has no QuickBooks invoice yet." }, 404);
    }

    const { data: office, error: officeError } = event.sales_office_uuid
      ? await supabase
          .from("SalesOffices")
          .select("quickbook_uuid")
          .eq("id", event.sales_office_uuid)
          .maybeSingle()
      : { data: null, error: null };
    if (officeError) throw new Error(`Failed to read the sales office: ${officeError.message}`);
    const connectionId = office?.quickbook_uuid ?? null;
    if (!connectionId) {
      return json({ error: "The quote's sales office has no QuickBooks connection." }, 409);
    }

    const invoice = await readRawQboInvoice(connectionId, event.qbo_invoice_id);
    if (!invoice) {
      return json(
        { error: `QuickBooks has no invoice ${event.qbo_invoice_id} in this company.` },
        404,
      );
    }

    // Formatted, so the browser shows it readable without an extension.
    return new Response(
      JSON.stringify(
        {
          eventId,
          qboEnvironment: process.env.QBO_ENVIRONMENT === "sandbox" ? "sandbox" : "production",
          qboInvoiceId: event.qbo_invoice_id,
          invoice,
        },
        null,
        2,
      ),
      { status: 200, headers: { "Content-Type": "application/json; charset=utf-8" } },
    );
  } catch (error: any) {
    if (error instanceof Response) return error;
    console.error("Failed to read the QuickBooks invoice:", error);
    return json({ error: error.message || "Failed to read the invoice" }, 500);
  }
}
