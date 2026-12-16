import { computeIndicativeEstimate } from "./pricing";
import { evaluateQuietHours } from "./quietHours";
import {
  ContactRecord,
  OutboxMessage,
  PipelineStage,
  WorkflowBranch,
  WorkflowExecutionLog,
} from "./types";

export function renderMergeFields(template: string, contact: ContactRecord): string {
  const est = contact.indicativeEstimate;
  const tokens: Record<string, string> = {
    "{{contact.first_name}}": contact.firstName || "there",
    "{{contact.phone}}": contact.phone || "",
    "{{contact.email}}": contact.email || "",
    "{{contact.enquiry_type}}": contact.customFields.enquiryType,
    "{{contact.garment_type}}": contact.customFields.garmentType,
    "{{contact.estimated_quantity}}": String(contact.customFields.estimatedQuantity),
    "{{contact.branding_needed}}": contact.customFields.brandingNeeded,
    "{{contact.timeline__urgency}}": contact.customFields.timelineUrgency,
    "{{contact.delivery_location}}": contact.customFields.deliveryLocation,
    "{{contact.company_or_event_name}}": contact.customFields.companyOrEventName?.trim() || "Individual",
    "{{estimate.per_piece}}": est.perPieceRangeLabel,
    "{{estimate.total}}": est.indicativeTotalRangeLabel,
    "{{estimate.turnaround}}": est.turnaroundLabel,
    "{{estimate.delivery}}": est.deliveryLabel,
  };

  let out = template;
  for (const [key, val] of Object.entries(tokens)) {
    out = out.split(key).join(val);
  }
  return out;
}

export function classifyEnquiry(contact: ContactRecord): {
  branch: WorkflowBranch;
  isDisqualifiedUnder25: boolean;
  isRush: boolean;
} {
  const est = contact.indicativeEstimate;
  const isRush = contact.customFields.timelineUrgency === "Rush (7–10 days)";

  if (!est.supported) {
    const isUnder25 =
      contact.customFields.enquiryType !== "Alterations / Fabric Only / Other" &&
      contact.customFields.estimatedQuantity < 25;
    return { branch: "Disqualified (Cannot Serve)", isDisqualifiedUnder25: isUnder25, isRush };
  }

  if (contact.customFields.enquiryType === "Bulk / Corporate Order" && contact.customFields.estimatedQuantity >= 25) {
    return { branch: "Bulk / Corporate Order (25+ pcs)", isDisqualifiedUnder25: false, isRush };
  }

  return { branch: "Individual Made-to-Measure", isDisqualifiedUnder25: false, isRush };
}

export function executeEnquiryWorkflow(
  contact: ContactRecord,
  simulatedIstHour: number | null,
  now: Date = new Date()
): {
  updatedContact: ContactRecord;
  outboxItems: OutboxMessage[];
  log: WorkflowExecutionLog;
} {
  const quiet = evaluateQuietHours(simulatedIstHour, now);
  const estimate = computeIndicativeEstimate(contact.customFields);
  const enrichedContact: ContactRecord = { ...contact, indicativeEstimate: estimate };

  const { branch, isDisqualifiedUnder25, isRush } = classifyEnquiry(enrichedContact);
  const nowIso = now.toISOString();

  const tags = new Set<string>(enrichedContact.tags);
  tags.add("source:funnel-form");
  if (enrichedContact.customFields.deliveryLocation === "Bengaluru") {
    tags.add("delivery:bengaluru-free");
  } else {
    tags.add("delivery:pan-india-courier");
  }

  const stepsExecuted: string[] = [
    "Trigger: Form Submitted (Thread & Co. Smart Funnel)",
    "Action: Add Tag [source:funnel-form]",
    "Action: Create/Update Opportunity in [Thread & Co. — Enquiries]",
  ];

  const outboxItems: OutboxMessage[] = [];
  const newChatMessages = [...enrichedContact.messages];
  let nextStage: PipelineStage = "New Enquiry";
  let botActive = true;

  const customerStatus = quiet.isQuiet ? "queued_quiet_hours" : "sent";
  const quietStepNote = quiet.isQuiet
    ? `Wait: Quiet Hours Guard (${quiet.clockLabel}) -> Customer SMS/Email queued until 08:00 AM IST`
    : `Wait: Quiet Hours Guard (${quiet.clockLabel}) -> Window Open (8 AM–9 PM IST)`;

  if (branch === "Disqualified (Cannot Serve)") {
    const disqTag = isDisqualifiedUnder25 ? "status:disqualified-under-25" : "status:disqualified-unsupported";
    tags.add(disqTag);
    nextStage = "Not a Fit / Closed";
    // Keep botActive = true so if they reply on WhatsApp ("Actually we need 50 pcs!"), bot can re-qualify!
    botActive = true;

    const waBody = renderMergeFields(
      `Hi {{contact.first_name}}, thank you for writing to Thread & Co. in Bengaluru!\n\nBecause everything we stitch is made to order in our 9-tailor workshop, our minimum for bulk or printed orders is 25 pieces, and we don't offer single-piece printed t-shirts, fabric-only sales, or alterations on outside garments.\n\nWe wanted to let you know right away so you aren't kept waiting. If your count reaches 25+ or you'd like custom-tailored shirts, trousers, blazers, or occasion wear, just reply here!`,
      enrichedContact
    );

    outboxItems.push({
      id: `msg_${Date.now()}_wa`,
      contactId: enrichedContact.id,
      contactName: enrichedContact.firstName,
      channel: "whatsapp",
      recipient: enrichedContact.phone,
      body: waBody,
      status: customerStatus,
      scheduledForLabel: quiet.scheduledLabel,
      createdAt: nowIso,
      workflowStep: "Branch A: Polite Decline WhatsApp",
    });

    if (!quiet.isQuiet) {
      newChatMessages.push({
        id: `chat_${Date.now()}_wa`,
        sender: "bot",
        senderName: "Thread & Co. Workflow",
        text: waBody,
        timestamp: nowIso,
      });
    }

    stepsExecuted.push(
      `Condition: 3-Way Split -> [Branch A: Disqualified (${isDisqualifiedUnder25 ? "<25 pcs" : "Unsupported"})]`,
      `Action: Add Tag [${disqTag}]`,
      "Action: Move Pipeline -> [Not a Fit / Closed]",
      quietStepNote,
      `Action: WhatsApp (SMS) -> Polite Decline (${customerStatus})`
    );
  } else if (branch === "Bulk / Corporate Order (25+ pcs)") {
    tags.add("type:bulk-corporate");
    if (isRush) tags.add("priority:rush");
    nextStage = "Priority — Bulk / Rush";

    const alertBody = renderMergeFields(
      `PRIORITY CORPORATE LEAD ({{contact.company_or_event_name}}):\n• Contact: {{contact.first_name}} ({{contact.phone}})\n• Order: {{contact.estimated_quantity}} × {{contact.garment_type}} ({{contact.branding_needed}})\n• Indicative Range: {{estimate.per_piece}} (${estimate.indicativeTotalRangeLabel})\n• Delivery: {{estimate.delivery}}\n• Timeline: {{contact.timeline__urgency}}\n\nSLA: Reply within 1 hour during workshop hours (Mon–Sat, 10am–7pm).`,
      enrichedContact
    );

    outboxItems.push({
      id: `msg_${Date.now()}_alert`,
      contactId: enrichedContact.id,
      contactName: enrichedContact.firstName,
      channel: "internal_alert",
      recipient: "Meera & Rohit (Urgent Corporate Queue)",
      subject: renderMergeFields(`PRIORITY BULK: {{contact.first_name}} — {{contact.estimated_quantity}} pcs`, enrichedContact),
      body: alertBody,
      status: "sent",
      createdAt: nowIso,
      workflowStep: "Branch B: Immediate Internal Alert to Meera",
    });

    const waBody = renderMergeFields(
      `Hi {{contact.first_name}}, thanks for reaching out to Thread & Co. in Bengaluru!\n\nWe received your enquiry for {{contact.estimated_quantity}} {{contact.garment_type}}s ({{contact.branding_needed}}). As an indicative guide only, that tier is {{estimate.per_piece}} ({{estimate.total}}), including 1 free design mock-up.\n\nMeera or Rohit will review your details and share a firm quote shortly (workshop hours: Mon–Sat, 10am–7pm). Reply here with your logo or fabric preference!`,
      enrichedContact
    );

    const emailSubject = renderMergeFields(`Your bulk apparel enquiry — Thread & Co., Bengaluru`, enrichedContact);
    const emailBody = renderMergeFields(
      `Hi {{contact.first_name}},\n\nThank you for contacting Thread & Co. for {{contact.estimated_quantity}} {{contact.garment_type}}s.\n\nSummary & Indicative Guide:\n• Indicative Range: {{estimate.per_piece}} ({{estimate.total}}) — firm quote confirmed by Meera or Rohit\n• Mock-up: 1 free design mock-up included (Rs 500 per extra revision round)\n• Turnaround: {{estimate.turnaround}}\n• Delivery: {{estimate.delivery}}\n• Timeline noted: {{contact.timeline__urgency}}\n\nWarm regards,\nMeera & Rohit · Thread & Co. (Mon–Sat, 10am–7pm)`,
      enrichedContact
    );

    outboxItems.push(
      {
        id: `msg_${Date.now()}_wa`,
        contactId: enrichedContact.id,
        contactName: enrichedContact.firstName,
        channel: "whatsapp",
        recipient: enrichedContact.phone,
        body: waBody,
        status: customerStatus,
        scheduledForLabel: quiet.scheduledLabel,
        createdAt: nowIso,
        workflowStep: "Branch B: Corporate Bulk WhatsApp",
      },
      {
        id: `msg_${Date.now()}_email`,
        contactId: enrichedContact.id,
        contactName: enrichedContact.firstName,
        channel: "email",
        recipient: enrichedContact.email,
        subject: emailSubject,
        body: emailBody,
        status: customerStatus,
        scheduledForLabel: quiet.scheduledLabel,
        createdAt: nowIso,
        workflowStep: "Branch B: Corporate Bulk Email",
      }
    );

    if (!quiet.isQuiet) {
      newChatMessages.push({
        id: `chat_${Date.now()}_wa`,
        sender: "bot",
        senderName: "Thread & Co. Workflow",
        text: waBody,
        timestamp: nowIso,
      });
    }

    stepsExecuted.push(
      "Condition: 3-Way Split -> [Branch B: Bulk / Corporate Order (25+ pcs)]",
      `Action: Add Tag [type:bulk-corporate${isRush ? ", priority:rush" : ""}]`,
      "Action: Move Pipeline -> [Priority — Bulk / Rush]",
      "Action: Internal Alert to Meera -> Sent Immediately (bypasses quiet hours)",
      quietStepNote,
      `Action: WhatsApp (SMS) -> Corporate Indicative Range (${customerStatus})`,
      `Action: Email -> Bulk Overview & Mock-up Details (${customerStatus})`
    );
  } else {
    tags.add("type:individual-mtm");
    if (isRush) {
      tags.add("priority:rush");
      nextStage = "Priority — Bulk / Rush";
      outboxItems.push({
        id: `msg_${Date.now()}_alert`,
        contactId: enrichedContact.id,
        contactName: enrichedContact.firstName,
        channel: "internal_alert",
        recipient: "Meera (Rush Capacity Check)",
        subject: renderMergeFields(`RUSH MTM CHECK: {{contact.first_name}} — {{contact.garment_type}}`, enrichedContact),
        body: renderMergeFields(
          `Individual Made-to-Measure RUSH request:\n• Name: {{contact.first_name}} ({{contact.phone}})\n• Garment: {{contact.garment_type}} × {{contact.estimated_quantity}}\n• Indicative: {{estimate.total}}\n\nPlease check 9-tailor capacity (+30% rush, min 7 days).`,
          enrichedContact
        ),
        status: "sent",
        createdAt: nowIso,
        workflowStep: "Branch C: Individual Rush Alert to Meera",
      });
    } else {
      nextStage = "Qualifying (Bot / WhatsApp)";
    }

    const homeVisitSentence = enrichedContact.indicativeEstimate.homeVisitLabel
      ? enrichedContact.indicativeEstimate.homeVisitLabel
      : "Home measurement visit: Rs 300 (waived above Rs 10,000)";

    const waBody = renderMergeFields(
      `Hi {{contact.first_name}}, lovely to hear from you! Welcome to Thread & Co. in Bengaluru.\n\nFor made-to-measure {{contact.garment_type}}, pricing starts {{estimate.per_piece}} (firm quote confirmed by Meera or Rohit once you select your fabric). Standard stitching is {{estimate.turnaround}}.\n\n${homeVisitSentence}. Would you like to visit our Bengaluru workshop (Mon–Sat, 10am–7pm) or schedule a home visit?`,
      enrichedContact
    );

    const emailSubject = renderMergeFields(`Your made-to-measure enquiry — Thread & Co.`, enrichedContact);
    const emailBody = renderMergeFields(
      `Hi {{contact.first_name}},\n\nThanks for enquiring about a custom {{contact.garment_type}} with Thread & Co.\n\n• Indicative Starting Price: {{estimate.per_piece}}\n• Turnaround: {{estimate.turnaround}}\n• Measurement: ${homeVisitSentence}\n• Delivery: {{estimate.delivery}}\n\nReply on WhatsApp or visit us Mon–Sat, 10am–7pm.\n\nMeera & Rohit · Thread & Co.`,
      enrichedContact
    );

    outboxItems.push(
      {
        id: `msg_${Date.now()}_wa`,
        contactId: enrichedContact.id,
        contactName: enrichedContact.firstName,
        channel: "whatsapp",
        recipient: enrichedContact.phone,
        body: waBody,
        status: customerStatus,
        scheduledForLabel: quiet.scheduledLabel,
        createdAt: nowIso,
        workflowStep: "Branch C: Individual MTM WhatsApp",
      },
      {
        id: `msg_${Date.now()}_email`,
        contactId: enrichedContact.id,
        contactName: enrichedContact.firstName,
        channel: "email",
        recipient: enrichedContact.email,
        subject: emailSubject,
        body: emailBody,
        status: customerStatus,
        scheduledForLabel: quiet.scheduledLabel,
        createdAt: nowIso,
        workflowStep: "Branch C: Individual MTM Email",
      }
    );

    if (!quiet.isQuiet) {
      newChatMessages.push({
        id: `chat_${Date.now()}_wa`,
        sender: "bot",
        senderName: "Thread & Co. Workflow",
        text: waBody,
        timestamp: nowIso,
      });
    }

    stepsExecuted.push(
      "Condition: 3-Way Split -> [Branch C: Individual Made-to-Measure]",
      `Action: Add Tag [type:individual-mtm${isRush ? ", priority:rush" : ""}]`,
      `Action: Move Pipeline -> [${nextStage}]`,
      ...(isRush
        ? ["Action: Internal Alert to Meera (Rush Check) -> Sent Immediately"]
        : ["Action: Standard Pacing (Corporate leads remain prioritized above individual)"]),
      quietStepNote,
      `Action: WhatsApp (SMS) -> Made-to-Measure Follow-up (${customerStatus})`,
      `Action: Email -> Made-to-Measure Guide (${customerStatus})`
    );
  }

  const updatedContact: ContactRecord = {
    ...enrichedContact,
    tags: [...tags],
    stage: nextStage,
    botActive,
    messages: newChatMessages,
    updatedAt: nowIso,
  };

  const log: WorkflowExecutionLog = {
    id: `wf_${Date.now()}`,
    contactId: enrichedContact.id,
    workflowName: "WF-01: Thread & Co. — New Enquiry Router",
    branch,
    stepsExecuted,
    quietHoursApplied: quiet.isQuiet,
    clockUsedLabel: quiet.clockLabel,
    executedAt: nowIso,
  };

  return { updatedContact, outboxItems, log };
}
