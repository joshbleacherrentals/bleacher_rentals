import { getBaseUrl, getQboAccessTokenAndRealmId } from "@/features/quickbooks-integration/util";
import { createHash } from "crypto";
import { requireAuth } from "@/features/userAccess/logic/requireAuth";
import { NextRequest, NextResponse, after } from "next/server";
import { createServerSupabaseClient } from "@/utils/supabase/getClerkSupabaseServerClient";
import { createServiceRoleClient } from "@/utils/supabase/server";
import type { Json } from "../../../../../database.types";
import { DateTime } from "luxon";
import { generateDriverPdfBuffer } from "@/features/workTrackers/generatePdf";
import { interpretQboBillError } from "@/features/quickbooks-integration/interpretQboBillError";
import { hasQuickBooksBill } from "@/features/workTrackers/logic/workTrackerBilledWeek";

// Kept for when this project is on a plan where it isn't silently capped
// (see the `after()` use below for what actually fixes this on Hobby): on
// Hobby every function is hard-capped at 10s regardless of what's set here,
// no override possible; on Pro/Enterprise this raises the real limit for
// this route only.
export const maxDuration = 60;

async function uploadPdfToQbo(
  accessToken: string,
  realmId: string,
  baseUrl: string,
  billId: string,
  fileName: string,
  pdfBuffer: Buffer,
): Promise<void> {
  const metadata = JSON.stringify({
    AttachableRef: [{ EntityRef: { type: "Bill", value: billId } }],
    ContentType: "application/pdf",
    FileName: fileName,
  });

  const formData = new FormData();
  formData.append(
    "file_metadata_01",
    new Blob([metadata], { type: "application/json" }),
    "attachment.json",
  );
  formData.append(
    "file_content_01",
    new Blob([new Uint8Array(pdfBuffer)], { type: "application/pdf" }),
    fileName,
  );

  const res = await fetch(`${baseUrl}/${realmId}/upload?minorversion=40`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
    body: formData,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    console.error("Failed to upload PDF attachment to QBO:", err);
  }
}

/**
 * The one line of a bill whose week has no work trackers left: $0, on the account, tax code and
 * class of the line the bill already has (QuickBooks takes no bill without a line).
 */
function emptyWeekLine(lines: any[] | undefined) {
  const detail = lines?.find(
    (line) => line.DetailType === "AccountBasedExpenseLineDetail",
  )?.AccountBasedExpenseLineDetail;
  if (!detail) {
    throw new Error("This bill has no expense line to bring to $0. Change it in QuickBooks.");
  }
  const { AccountRef, TaxCodeRef, ClassRef } = detail;
  return {
    DetailType: "AccountBasedExpenseLineDetail",
    Amount: 0,
    Description: "No work trackers this week",
    AccountBasedExpenseLineDetail: {
      AccountRef,
      ...(TaxCodeRef ? { TaxCodeRef } : {}),
      ...(ClassRef ? { ClassRef } : {}),
    },
  };
}

export async function POST(req: NextRequest) {
  let workTrackerGroupId: string | undefined;

  try {
    await requireAuth();
    const body = await req.json();
    const { driverUuid, startDate, billId, syncToken } = body;

    if (!driverUuid || !startDate) {
      return NextResponse.json(
        { error: "Missing required fields: driverUuid, startDate" },
        { status: 400 },
      );
    }

    // Get Supabase client
    const supabase = createServerSupabaseClient();

    // The client names the group to record the bill against. Check it is this driver's group for
    // this week before anything else: a stale payment window once sent one driver's uuid with
    // another driver's group id, and the bill landed on the wrong group. `workTrackerGroupId`
    // stays unset until it passes, so the error paths below never write to someone else's group.
    if (body.workTrackerGroupId) {
      const { data: group, error: groupError } = await supabase
        .from("WorkTrackerGroups")
        .select("id, driver_uuid, week_start")
        .eq("id", body.workTrackerGroupId)
        .maybeSingle();

      if (groupError) {
        return NextResponse.json(
          { error: `Failed to verify work tracker group: ${groupError.message}` },
          { status: 500 },
        );
      }
      if (!group) {
        return NextResponse.json({ error: "Work tracker group not found" }, { status: 400 });
      }
      if (group.driver_uuid !== driverUuid || group.week_start !== startDate) {
        return NextResponse.json(
          { error: "Work tracker group does not belong to this driver and week" },
          { status: 400 },
        );
      }
      workTrackerGroupId = group.id;
    }

    // The week's bill is read from the database, never taken from the request. A week that has one
    // is only ever updated: a second bill would be a second payment, and the database refuses to
    // record its id (docs/specs/work-tracker-billed-week-lock.md D14).
    const { data: weekGroup, error: weekGroupError } = await supabase
      .from("WorkTrackerGroups")
      .select("id, qbo_bill_id")
      .eq("driver_uuid", driverUuid)
      .eq("week_start", startDate)
      .maybeSingle();

    if (weekGroupError) {
      return NextResponse.json(
        { error: `Failed to look up the week's bill: ${weekGroupError.message}` },
        { status: 500 },
      );
    }
    const weekBillId = hasQuickBooksBill(weekGroup?.qbo_bill_id) ? weekGroup!.qbo_bill_id! : null;
    // The request may name no group; the bill is still recorded on the week's own.
    if (weekGroup) workTrackerGroupId = weekGroup.id;

    // Calculate end date (7 days after start)
    const endDate = DateTime.fromISO(startDate).plus({ days: 7 }).toISODate();

    // Fetch driver with vendor info (including qbo_connection_uuid)
    const { data: driver, error: driverError } = await supabase
      .from("Drivers")
      .select(
        `
        id,
        vendor_uuid,
        user_uuid,
        vendor:Vendors(id, qbo_vendor_id, qbo_connection_uuid, display_name),
        user:Users(first_name, last_name)
      `,
      )
      .eq("id", driverUuid)
      .single();

    if (driverError || !driver) {
      return NextResponse.json({ error: "Driver not found" }, { status: 404 });
    }

    // Check if vendor is assigned
    if (!driver.vendor_uuid || !driver.vendor) {
      return NextResponse.json(
        { error: "Driver must have a vendor assigned to create a bill" },
        { status: 400 },
      );
    }

    // Check if vendor has QBO ID and connection
    const vendor = Array.isArray(driver.vendor) ? driver.vendor[0] : driver.vendor;
    if (!vendor.qbo_vendor_id) {
      return NextResponse.json(
        { error: `Vendor "${vendor.display_name}" is not linked to QuickBooks` },
        { status: 400 },
      );
    }
    if (!vendor.qbo_connection_uuid) {
      return NextResponse.json(
        { error: `Vendor "${vendor.display_name}" has no QuickBooks connection assigned` },
        { status: 400 },
      );
    }

    const connectionId = vendor.qbo_connection_uuid;

    // Fetch connection's default tax code
    const { data: connectionRow } = await supabase
      .from("QboConnections")
      .select("qbo_tax_code_id")
      .eq("id", connectionId)
      .single();
    const defaultTaxCodeId = connectionRow?.qbo_tax_code_id ?? "NON";

    // What the bill is about to be made from, taken before the trackers are read: afterwards the
    // database compares it with what is there then (docs/specs/work-tracker-billed-week-lock.md D20).
    // Only the server may take it or settle it, hence the service role.
    const admin = await createServiceRoleClient();
    let billed: unknown = null;
    if (weekGroup) {
      const { data: snapshot, error: snapshotError } = await admin.rpc(
        "work_tracker_bill_snapshot",
        { p_group: weekGroup.id },
      );
      if (snapshotError) {
        return NextResponse.json(
          { error: `Failed to read the week's work trackers: ${snapshotError.message}` },
          { status: 500 },
        );
      }
      billed = snapshot;
    }

    // Fetch work trackers for this driver and week with address info
    const { data: workTrackers, error: wtError } = await supabase
      .from("WorkTrackers")
      .select(
        `
        id,
        pay_cents,
        date,
        pickup_address_uuid,
        dropoff_address_uuid,
        work_tracker_type_uuid,
        pickup_address:Addresses!worktrackers_pickup_address_uuid_fkey(street, city),
        dropoff_address:Addresses!worktrackers_dropoff_address_uuid_fkey(street, city, state_province),
        work_tracker_type:WorkTrackerTypes(display_name)
      `,
      )
      .eq("driver_uuid", driverUuid)
      .gte("date", startDate)
      .lt("date", endDate);

    if (wtError) {
      return NextResponse.json(
        { error: `Failed to fetch work trackers: ${wtError.message}` },
        { status: 500 },
      );
    }

    // A week that lost its last tracker after its bill was made still has that bill: it is brought
    // to $0 (docs/specs/work-tracker-billed-week-lock.md D19). With no bill there is nothing to write.
    const isEmptyWeek = !workTrackers || workTrackers.length === 0;
    if (isEmptyWeek && !weekBillId) {
      return NextResponse.json(
        { error: "No work trackers found for this driver in the specified week" },
        { status: 404 },
      );
    }

    // Without the group there is nowhere to record the bill's id, and a bill that is not recorded
    // is made again by the next request.
    if (!weekGroup) {
      return NextResponse.json(
        { error: "This driver's week has no work tracker group, so a bill could not be saved" },
        { status: 409 },
      );
    }

    // Calculate total amount in dollars
    const totalCents = (workTrackers ?? []).reduce(
      (sum: number, wt: any) => sum + (wt.pay_cents || 0),
      0,
    );
    const totalAmount = totalCents / 100;

    // Format bill date (Sunday of the week - end date minus 1 day)
    const billDate = DateTime.fromISO(endDate!).minus({ days: 1 }).toISODate();

    // Format bill number (MM/DD-MM/DD)
    const startDateObj = DateTime.fromISO(startDate);
    const endDateObj = DateTime.fromISO(endDate!).minus({ days: 1 });
    const billNumber = `${startDateObj.toFormat("MM/dd")}-${endDateObj.toFormat("MM/dd")}`;

    // Fetch zone QBO class mappings for this connection
    const { data: zoneClasses, error: zcError } = await supabase
      .from("ZoneQboClasses")
      .select("qbo_class_id, zone:Zones(id, state_provinces:ZoneStateProvinces(state_province))")
      .eq("qbo_connection_uuid", connectionId);

    if (zcError) {
      return NextResponse.json(
        { error: `Failed to fetch zone classes: ${zcError.message}` },
        { status: 500 },
      );
    }

    // Build mapping: state_province → qbo_class_id for this connection
    const stateToClassId: Record<string, string> = {};
    for (const zc of zoneClasses || []) {
      const zone = Array.isArray(zc.zone) ? zc.zone[0] : zc.zone;
      if (!zone) continue;
      const stateProvinces = (zone as any).state_provinces as { state_province: string }[];
      for (const sp of stateProvinces) {
        stateToClassId[sp.state_province] = zc.qbo_class_id;
      }
    }

    // Fetch work tracker type QBO account mappings for this connection
    const { data: typeAccounts, error: taError } = await supabase
      .from("WorkTrackerTypeQboAccounts")
      .select("work_tracker_type_uuid, qbo_account_id")
      .eq("qbo_connection_uuid", connectionId);

    if (taError) {
      return NextResponse.json(
        { error: `Failed to fetch type accounts: ${taError.message}` },
        { status: 500 },
      );
    }

    // Build mapping: work_tracker_type_uuid → qbo_account_id
    const typeToAccountId: Record<string, string> = {};
    for (const ta of typeAccounts || []) {
      typeToAccountId[ta.work_tracker_type_uuid] = ta.qbo_account_id;
    }

    // Validate that every work tracker has a type with a QB account for this connection
    const missingCategories: string[] = [];
    for (const wt of workTrackers ?? []) {
      const typeUuid = (wt as any).work_tracker_type_uuid;
      if (!typeUuid || !typeToAccountId[typeUuid]) {
        const typeData = Array.isArray(wt.work_tracker_type)
          ? wt.work_tracker_type[0]
          : wt.work_tracker_type;
        const typeName = typeData?.display_name ?? "Unknown type";
        if (!missingCategories.includes(typeName)) missingCategories.push(typeName);
      }
    }

    if (missingCategories.length > 0) {
      const typeList = missingCategories.join(", ");
      return NextResponse.json(
        {
          error: `Cannot create bill: the following work tracker ${missingCategories.length === 1 ? "type has" : "types have"} no QuickBooks account assigned for this connection: ${typeList}. Please edit work tracker types and assign a QuickBooks account.`,
        },
        { status: 400 },
      );
    }

    let lineItems: object[] = (workTrackers ?? []).map((wt: any) => {
      const pickupAddr = Array.isArray(wt.pickup_address)
        ? wt.pickup_address[0]
        : wt.pickup_address;
      const dropoffAddr = Array.isArray(wt.dropoff_address)
        ? wt.dropoff_address[0]
        : wt.dropoff_address;

      const pickupLocation = pickupAddr
        ? `${pickupAddr.street || "Unknown"}${pickupAddr.city ? `, ${pickupAddr.city}` : ""}`
        : "Unknown";
      const dropoffLocation = dropoffAddr
        ? `${dropoffAddr.street || "Unknown"}${dropoffAddr.city ? `, ${dropoffAddr.city}` : ""}`
        : "Unknown";

      const description = `From ${pickupLocation} to ${dropoffLocation}`;
      const amount = (wt.pay_cents || 0) / 100;

      // Look up QuickBooks class from the dropoff state/province's zone
      const dropoffState = dropoffAddr?.state_province;
      const classId = dropoffState ? stateToClassId[dropoffState] : undefined;

      // Look up QB account from the junction table mapping
      const typeUuid = wt.work_tracker_type_uuid;
      const accountId = typeUuid ? typeToAccountId[typeUuid] : undefined;

      return {
        DetailType: "AccountBasedExpenseLineDetail",
        Amount: amount,
        Description: description,
        AccountBasedExpenseLineDetail: {
          AccountRef: {
            value: accountId!,
          },
          TaxCodeRef: { value: defaultTaxCodeId },
          ...(classId ? { ClassRef: { value: classId } } : {}),
        },
      };
    });

    // Get QuickBooks credentials for the vendor's connection
    const { accessToken, realmId } = await getQboAccessTokenAndRealmId(connectionId);
    const baseUrl = getBaseUrl();

    // QuickBooks refused to read or to write the bill: mark the week and say why.
    const failBill = async (failed: Response) => {
      const errorData = await failed.json().catch(() => ({ error: "Unknown error" }));
      console.error("QuickBooks API error:", JSON.stringify(errorData, null, 2));

      // Update WorkTrackerGroup status to error
      if (workTrackerGroupId) {
        const { error: updateError } = await supabase
          .from("WorkTrackerGroups")
          .update({ status: "qbo_bill_error" })
          .eq("id", workTrackerGroupId);

        if (updateError) {
          console.error("Failed to update error status:", updateError);
        }
      }

      return NextResponse.json(
        {
          error: interpretQboBillError(errorData),
          details: errorData,
        },
        { status: failed.status },
      );
    };

    // Create or update the bill in QuickBooks. Only the week's own bill is ever updated.
    let target: { billId: string; syncToken: string } | null =
      weekBillId && billId === weekBillId && syncToken ? { billId: weekBillId, syncToken } : null;

    // Written on the bill, so a bill that was made but never saved here can be found again. Bill
    // numbers cannot do that: drivers of one vendor share the number of a week.
    const weekMarker = `Dash bill ${weekGroup.id}`;

    if (!weekBillId) {
      const query = `select * from Bill where DocNumber = '${billNumber}' and TxnDate = '${billDate}'`;
      const search = await fetch(
        `${baseUrl}/${realmId}/query?query=${encodeURIComponent(query)}&minorversion=40`,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
        },
      );
      if (!search.ok) return failBill(search);

      const bills: { Id: string; SyncToken: string; PrivateNote?: string }[] =
        (await search.json()).QueryResponse?.Bill ?? [];
      const unsaved = bills.find((bill) => bill.PrivateNote?.includes(weekMarker));
      if (unsaved) target = { billId: unsaved.Id, syncToken: unsaved.SyncToken };
    }

    // Try Again and Create on a week that has a bill: update that bill, from the version
    // QuickBooks holds now. An empty week is read too: its $0 line keeps the bill's account.
    if (weekBillId && (!target || isEmptyWeek)) {
      const current = await fetch(`${baseUrl}/${realmId}/bill/${weekBillId}?minorversion=40`, {
        method: "GET",
        headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
      });
      if (!current.ok) return failBill(current);

      const bill = (await current.json()).Bill;
      if (!bill?.SyncToken) {
        throw new Error("QuickBooks did not return this week's bill, so nothing was changed.");
      }
      target = { billId: weekBillId, syncToken: bill.SyncToken };
      if (isEmptyWeek) lineItems = [emptyWeekLine(bill.Line)];
    }

    const isUpdate = !!target;
    const billPayload = {
      ...(target ? { Id: target.billId, SyncToken: target.syncToken } : {}),
      VendorRef: {
        value: vendor.qbo_vendor_id,
      },
      Line: lineItems,
      TxnDate: billDate,
      DocNumber: billNumber,
      PrivateNote: weekMarker,
      GlobalTaxCalculation: "TaxExcluded",
    };

    console.log(
      `${isUpdate ? "Updating" : "Creating"} bill with payload:`,
      JSON.stringify(billPayload, null, 2),
    );

    // Two requests for one week that arrive together both find no bill. QuickBooks answers a
    // repeated `requestid` with the bill it already made (it takes 50 characters).
    const requestId = target
      ? ""
      : `&requestid=${createHash("sha256").update(weekGroup.id).digest("hex").slice(0, 50)}`;

    const writeBill = () =>
      fetch(`${baseUrl}/${realmId}/bill?minorversion=40${requestId}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(billPayload),
      });

    // 425: another request is making this very bill right now. Once it is made, the same
    // `requestid` is answered with it.
    let response = await writeBill();
    for (let attempt = 0; response.status === 425 && attempt < 3; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      response = await writeBill();
    }

    if (!response.ok) return failBill(response);

    const billData = await response.json();
    console.log("Bill created successfully:", billData);

    const savedBillId = billData.Bill?.Id;

    // Update WorkTrackerGroup with bill ID and status — before responding,
    // and before the PDF step below. The client re-queries WorkTrackerGroups
    // after this request settles rather than reading status off this JSON
    // body, so this has to have landed by the time the response goes out.
    const { data: savedRows, error: updateError } = await supabase
      .from("WorkTrackerGroups")
      .update({
        qbo_bill_id: savedBillId,
        status: "qbo_bill_created",
      })
      .eq("id", weekGroup.id)
      .select("id");

    // A bill that is not saved leaves the week unlocked and looking unbilled: say so.
    if (updateError || !savedRows?.length) {
      console.error("Failed to update WorkTrackerGroup:", updateError);
      return NextResponse.json(
        {
          error: `QuickBooks bill ${savedBillId} was ${isUpdate ? "updated" : "created"}, but it could not be saved here. Press the button again: the same bill is used, not a second one.`,
        },
        { status: 500 },
      );
    }

    // "Bill needs update" is cleared only if nothing the bill holds changed while it was being made.
    // A tracker saved in those seconds is not on the bill, so the week stays (or becomes) marked.
    const { data: needsUpdate, error: settleError } = await admin.rpc("settle_work_tracker_bill", {
      p_group: weekGroup.id,
      p_billed: billed as Json,
    });
    if (settleError) {
      console.error("Failed to check the bill against the week:", settleError);
      return NextResponse.json(
        {
          error: `QuickBooks bill ${savedBillId} was saved, but it could not be checked against the week's work trackers. Press Update QuickBooks Bill.`,
        },
        { status: 500 },
      );
    }

    // Attach the PDF *after* responding, not before. It's the slowest part
    // of this route (a react-pdf render plus a second QBO upload call) and
    // isn't required for the bill to exist in QuickBooks or for the DB
    // update above. Doing it before the response meant a slow PDF step
    // could push the whole request past Hobby's 10s cap — and since the
    // Bill POST above had *already* succeeded by then, the client saw a
    // timeout with no billId to retry against, risking an actual duplicate
    // bill in QuickBooks on retry, not just a confusing error message.
    const pdfUserUuid = driver.user_uuid;
    if (savedBillId && pdfUserUuid) {
      after(async () => {
        try {
          const pdfBuffer = await generateDriverPdfBuffer(supabase, pdfUserUuid, startDate);
          const fileName = `work-trackers-${billNumber.replace(/\//g, "-")}.pdf`;
          await uploadPdfToQbo(accessToken, realmId, baseUrl, savedBillId, fileName, pdfBuffer);
        } catch (pdfErr) {
          console.error("Failed to generate or attach PDF to QBO bill:", pdfErr);
        }
      });
    }

    // Return success with bill details
    return NextResponse.json({
      success: true,
      billId: savedBillId,
      billNumber,
      totalAmount,
      updated: isUpdate,
      needsUpdate: needsUpdate === true,
      message: `Bill ${isUpdate ? "updated" : "created"} successfully for ${totalAmount.toFixed(2)}`,
    });
  } catch (error: any) {
    console.error("Create bill error:", error);

    // Update WorkTrackerGroup status to error if we have the ID
    if (workTrackerGroupId) {
      try {
        const errorSupabase = createServerSupabaseClient();
        const { error: updateError } = await errorSupabase
          .from("WorkTrackerGroups")
          .update({ status: "qbo_bill_error" })
          .eq("id", workTrackerGroupId);

        if (updateError) {
          console.error("Failed to update error status:", updateError);
        }
      } catch (err) {
        console.error("Failed to update error status:", err);
      }
    }

    if (error instanceof Response) return error;
    return NextResponse.json({ error: error.message || "Failed to create bill" }, { status: 500 });
  }
}
