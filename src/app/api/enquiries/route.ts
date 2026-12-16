import { NextRequest, NextResponse } from "next/server";
import { computeIndicativeEstimate } from "@/lib/pricing";
import { readStore, writeStore } from "@/lib/store";
import { ContactRecord, CustomFields } from "@/lib/types";
import { executeEnquiryWorkflow } from "@/lib/workflow";

export async function POST(req: NextRequest) {
  const body = await req.json();

  const firstName = String(body.firstName || "").trim();
  const phone = String(body.phone || "").trim();
  const email = String(body.email || "").trim();

  if (!firstName || !phone || !email) {
    return NextResponse.json({ error: "First name, WhatsApp number, and email are required." }, { status: 400 });
  }

  const customFields: CustomFields = {
    enquiryType: body.enquiryType || "Bulk / Corporate Order",
    garmentType: body.garmentType || "Round-neck T-shirt",
    estimatedQuantity: Math.max(1, Number(body.estimatedQuantity) || 1),
    brandingNeeded: body.brandingNeeded || "None (Plain / Tailored)",
    timelineUrgency: body.timelineUrgency || "Standard (2+ weeks)",
    deliveryLocation: body.deliveryLocation || "Bengaluru",
    homeVisitRequested: Boolean(body.homeVisitRequested),
    companyOrEventName: String(body.companyOrEventName || "").trim(),
  };

  const store = readStore();
  const now = new Date();
  const nowIso = now.toISOString();

  // Part 5 Safeguard: Duplicate-click / rapid re-submission guard (within 10 mins for same phone/email)
  const normalizedPhone = phone.replace(/\D/g, "");
  const existing = store.contacts.find((c) => {
    const samePhone = normalizedPhone && c.phone.replace(/\D/g, "") === normalizedPhone;
    const sameEmail = c.email.toLowerCase() === email.toLowerCase();
    const ageMs = now.getTime() - new Date(c.updatedAt).getTime();
    return (samePhone || sameEmail) && ageMs < 10 * 60 * 1000;
  });

  if (existing) {
    existing.firstName = firstName;
    existing.customFields = customFields;
    existing.indicativeEstimate = computeIndicativeEstimate(customFields);
    existing.updatedAt = nowIso;
    const { updatedContact, outboxItems, log } = executeEnquiryWorkflow(existing, store.simulatedIstHour, now);
    log.stepsExecuted.unshift("Deduplication Guard: Merged repeat submission into existing contact (10-min cooldown)");

    const idx = store.contacts.findIndex((c) => c.id === existing.id);
    store.contacts[idx] = updatedContact;
    store.outbox.unshift(...outboxItems);
    store.workflowLogs.unshift(log);
    writeStore(store);

    return NextResponse.json({ contact: updatedContact, outboxItems, log, deduplicated: true });
  }

  const newContact: ContactRecord = {
    id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    firstName,
    phone,
    email,
    customFields,
    indicativeEstimate: computeIndicativeEstimate(customFields),
    tags: [],
    stage: "New Enquiry",
    botActive: true,
    messages: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const { updatedContact, outboxItems, log } = executeEnquiryWorkflow(newContact, store.simulatedIstHour, now);

  store.contacts.unshift(updatedContact);
  store.outbox.unshift(...outboxItems);
  store.workflowLogs.unshift(log);
  writeStore(store);

  return NextResponse.json({ contact: updatedContact, outboxItems, log, deduplicated: false });
}
