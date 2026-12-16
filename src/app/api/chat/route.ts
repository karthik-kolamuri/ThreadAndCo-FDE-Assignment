import { NextRequest, NextResponse } from "next/server";
import { generateBotReply } from "@/lib/bot";
import { computeIndicativeEstimate } from "@/lib/pricing";
import { evaluateQuietHours } from "@/lib/quietHours";
import { readStore, writeStore } from "@/lib/store";
import { ContactRecord } from "@/lib/types";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const message = String(body.message || "").trim();
  const mode = body.mode === "human" ? "human" : "customer";
  const store = readStore();
  const quiet = evaluateQuietHours(store.simulatedIstHour);
  const nowIso = new Date().toISOString();

  // Support starting a brand-new cold WhatsApp conversation (without submitting the web form first!)
  let contact: ContactRecord | undefined;
  if (body.action === "new_cold_whatsapp") {
    const firstName = String(body.firstName || "WhatsApp Lead").trim();
    const phone = String(body.phone || "+91 98000 99999").trim();
    const customFields = {
      enquiryType: "Bulk / Corporate Order" as const,
      garmentType: "Round-neck T-shirt" as const,
      estimatedQuantity: 25,
      brandingNeeded: "Not sure yet" as const,
      timelineUrgency: "Standard (2+ weeks)" as const,
      deliveryLocation: "Bengaluru" as const,
      homeVisitRequested: false,
      companyOrEventName: "Direct WhatsApp",
    };
    contact = {
      id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      firstName,
      phone,
      email: "whatsapp-lead@pending.in",
      customFields,
      indicativeEstimate: computeIndicativeEstimate(customFields),
      tags: ["source:whatsapp-inbound"],
      stage: "Qualifying (Bot / WhatsApp)",
      botActive: true,
      messages: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    store.contacts.unshift(contact);
  } else {
    const contactId = String(body.contactId || "");
    if (!contactId) {
      return NextResponse.json({ error: "contactId is required." }, { status: 400 });
    }
    contact = store.contacts.find((c) => c.id === contactId);
  }

  if (!contact || !message) {
    return NextResponse.json({ error: "Contact and message are required." }, { status: 400 });
  }

  if (mode === "human") {
    contact.botActive = false;
    if (!contact.tags.includes("human:active")) contact.tags.push("human:active");
    contact.stage = "Human Review / Quoting";
    contact.updatedAt = nowIso;

    contact.messages.push({
      id: `chat_${Date.now()}_human`,
      sender: "human",
      senderName: "Meera (Human Takeover)",
      text: message,
      timestamp: nowIso,
    });

    store.outbox.unshift({
      id: `msg_${Date.now()}_human`,
      contactId: contact.id,
      contactName: contact.firstName,
      channel: "whatsapp",
      recipient: contact.phone,
      body: message,
      status: "sent",
      createdAt: nowIso,
      workflowStep: "Manual Reply (Bot Permanently Paused)",
    });

    writeStore(store);
    return NextResponse.json({ contact, botPaused: true });
  }

  contact.messages.push({
    id: `chat_${Date.now()}_cust`,
    sender: "customer",
    senderName: contact.firstName,
    text: message,
    timestamp: nowIso,
  });
  contact.updatedAt = nowIso;

  const botResult = generateBotReply(contact, message);
  for (const tag of botResult.addedTags) {
    if (!contact.tags.includes(tag)) contact.tags.push(tag);
  }

  if (botResult.requalifyBulkQty && botResult.requalifyBulkQty >= 25) {
    contact.customFields.enquiryType = "Bulk / Corporate Order";
    contact.customFields.estimatedQuantity = botResult.requalifyBulkQty;
    contact.indicativeEstimate = computeIndicativeEstimate(contact.customFields);
    contact.tags = contact.tags.filter((t) => !t.startsWith("status:disqualified"));
    contact.stage = "Priority — Bulk / Rush";
  }

  let queuedForQuietHours = false;
  if (botResult.reply) {
    if (quiet.isQuiet) {
      // Enforce Rule #4 on Conversation AI replies too: queue until 8:00 AM IST!
      queuedForQuietHours = true;
      store.outbox.unshift({
        id: `msg_${Date.now()}_bot_quiet`,
        contactId: contact.id,
        contactName: contact.firstName,
        channel: "whatsapp",
        recipient: contact.phone,
        body: botResult.reply,
        status: "queued_quiet_hours",
        scheduledForLabel: quiet.scheduledLabel,
        createdAt: nowIso,
        workflowStep: "Conversation AI Reply (Held for 8 AM Quiet Hours)",
      });
    } else {
      contact.messages.push({
        id: `chat_${Date.now()}_bot`,
        sender: "bot",
        senderName: "Thread & Co. AI Bot",
        text: botResult.reply,
        timestamp: new Date(Date.now() + 250).toISOString(),
      });
    }
  }

  if (botResult.shouldHandover) {
    contact.botActive = false;
    contact.handoverReason = botResult.handoverReason;
    if (!botResult.requalifyBulkQty) {
      contact.stage = "Human Review / Quoting";
    }

    store.outbox.unshift({
      id: `msg_${Date.now()}_handover`,
      contactId: contact.id,
      contactName: contact.firstName,
      channel: "internal_alert",
      recipient: "Meera & Rohit",
      subject: `BOT HANDOVER: ${contact.firstName}`,
      body: `Conversation AI escalated ${contact.firstName} (${contact.phone}). Reason: ${botResult.handoverReason}. Message: "${message}"`,
      status: "sent",
      createdAt: nowIso,
      workflowStep: "Conversation AI Handover Alert",
    });
  }

  writeStore(store);
  return NextResponse.json({
    contact,
    botReplied: Boolean(botResult.reply) && !queuedForQuietHours,
    queuedForQuietHours,
    handedOver: botResult.shouldHandover,
    requalified: Boolean(botResult.requalifyBulkQty),
  });
}
