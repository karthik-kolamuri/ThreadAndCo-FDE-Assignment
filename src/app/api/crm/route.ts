import { NextRequest, NextResponse } from "next/server";
import { evaluateQuietHours } from "@/lib/quietHours";
import { readStore, resetStore, writeStore } from "@/lib/store";
import { PipelineStage } from "@/lib/types";

export async function GET() {
  const store = readStore();
  return NextResponse.json({ ...store, quietStatus: evaluateQuietHours(store.simulatedIstHour) });
}

export async function PATCH(req: NextRequest) {
  const body = await req.json();
  const store = readStore();

  if ("simulatedIstHour" in body) {
    const val = body.simulatedIstHour;
    store.simulatedIstHour = val === null ? null : Number(val);

    const q = evaluateQuietHours(store.simulatedIstHour);
    if (!q.isQuiet) {
      for (const msg of store.outbox) {
        if (msg.status === "queued_quiet_hours") {
          msg.status = "sent";
          msg.scheduledForLabel = `Released at ${q.clockLabel}`;
          if (msg.channel === "whatsapp") {
            const contact = store.contacts.find((c) => c.id === msg.contactId);
            if (contact) {
              contact.messages.push({
                id: `chat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                sender: "bot",
                senderName: "Thread & Co. Workflow (08:00 AM Release)",
                text: msg.body,
                timestamp: new Date().toISOString(),
              });
            }
          }
        }
      }
    }
  }

  if (body.contactId && body.stage) {
    const contact = store.contacts.find((c) => c.id === body.contactId);
    if (contact) {
      contact.stage = body.stage as PipelineStage;
      contact.updatedAt = new Date().toISOString();
    }
  }

  if (body.contactId && body.firmQuote) {
    const contact = store.contacts.find((c) => c.id === body.contactId);
    if (contact) {
      const nowIso = new Date().toISOString();
      contact.firmQuoteSent = String(body.firmQuote);
      contact.botActive = false;
      contact.stage = "Human Review / Quoting";
      if (!contact.tags.includes("human:active")) contact.tags.push("human:active");
      contact.updatedAt = nowIso;

      const msgText = `Hi ${contact.firstName}, Meera here from Thread & Co. Your firm quote is ${contact.firmQuoteSent}. Once you confirm & share 50% advance (for bulk) or pick your fitting slot (for made-to-measure), we'll schedule it on our 9-tailor floor!`;
      contact.messages.push({
        id: `chat_${Date.now()}_quote`,
        sender: "human",
        senderName: "Meera (Firm Quote)",
        text: msgText,
        timestamp: nowIso,
      });
      store.outbox.unshift({
        id: `msg_${Date.now()}_quote`,
        contactId: contact.id,
        contactName: contact.firstName,
        channel: "whatsapp",
        recipient: contact.phone,
        body: msgText,
        status: "sent",
        createdAt: nowIso,
        workflowStep: "Meera Firm Quote Dispatched (Bot Stopped)",
      });
    }
  }

  writeStore(store);
  return NextResponse.json({ ...store, quietStatus: evaluateQuietHours(store.simulatedIstHour) });
}

export async function DELETE() {
  const store = resetStore();
  return NextResponse.json({ ...store, quietStatus: evaluateQuietHours(store.simulatedIstHour) });
}
