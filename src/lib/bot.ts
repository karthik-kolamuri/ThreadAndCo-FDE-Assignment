import { ContactRecord } from "./types";

export interface BotReplyResult {
  reply: string | null;
  shouldHandover: boolean;
  handoverReason?: string;
  requalifyBulkQty?: number;
  addedTags: string[];
}

function getBulkTierPrice(garment: string, qty: number): number | null {
  const table: Record<string, [number, number, number]> = {
    "round-neck": [420, 350, 290],
    round: [420, 350, 290],
    polo: [590, 510, 440],
    hoodie: [1150, 980, 850],
    "staff shirt": [780, 690, 610],
  };
  for (const [k, [t25, t50, t200]] of Object.entries(table)) {
    if (garment.includes(k)) {
      return qty >= 200 ? t200 : qty >= 50 ? t50 : t25;
    }
  }
  return null;
}

/**
 * Thread & Co. Conversation AI Engine
 * Grounded strictly in the client brief:
 * - Multi-turn aware (handles bare numeric replies like "30" or "12" after bot asks quantity).
 * - Never quotes a firm price (indicative tiers/starting prices only).
 * - Never promises a rush timeline (+30% extra, min 7 days, Meera decides case by case).
 * - Politely turns away <25 printed items, single-piece prints, fabric-only, and outside alterations.
 * - Re-qualifies if a <25 lead updates quantity to 25+ on WhatsApp.
 * - Stops talking permanently once a human takes over (botActive === false).
 */
export function generateBotReply(contact: ContactRecord, incomingText: string): BotReplyResult {
  if (!contact.botActive) {
    return { reply: null, shouldHandover: false, addedTags: [] };
  }

  const text = incomingText.toLowerCase().trim();
  const addedTags: string[] = [];

  // 1. Unsupported services (Rule #2 + Brief)
  if (
    /\balter(ation|ations|ing)?\b/.test(text) ||
    /\bfabric[\s-]*only\b/.test(text) ||
    /\bjust fabric\b/.test(text) ||
    /\bsingle[\s-]*(piece|pc|t-?shirt|tee)\b/.test(text) ||
    /\b1\s*(printed\s*)?(t-?shirt|tee|hoodie|polo)\b/.test(text)
  ) {
    addedTags.push("status:disqualified-unsupported");
    return {
      reply:
        `Thanks for checking, ${contact.firstName}! Everything at Thread & Co. is custom-stitched to order in our Bengaluru workshop, so we don't offer alterations on outside garments, fabric-only sales, or single-piece printed t-shirts (our bulk/printed minimum is 25 pieces). If you ever need 25+ team/event pieces or made-to-measure shirts, trousers, blazers, or occasion wear, we'd love to help!`,
      shouldHandover: false,
      addedTags,
    };
  }

  // 2. Rush job check (Rule #5: never promise a rush timeline, always escalate to Meera)
  if (/\b(rush|urgent|asap|tomorrow|this week|few days|3 days|4 days|5 days|6 days|fast)\b/.test(text)) {
    addedTags.push("priority:rush", "bot:handed-over");
    return {
      reply:
        `I can't promise a rush date automatically, ${contact.firstName} — rush orders (30% extra, minimum 7 days) depend on our 9-tailor workshop capacity, and Meera decides case by case. I've alerted Meera right now so she can check capacity and reply to you directly.`,
      shouldHandover: true,
      handoverReason: "Rush timeline requested — escalated to Meera (Rule #5)",
      addedTags,
    };
  }

  // 3. Firm quote / final price / discount request (Rule #1)
  if (/\b(final price|exact price|firm quote|exact quote|best price|discount|how much total|final cost)\b/.test(text)) {
    addedTags.push("bot:handed-over");
    return {
      reply:
        `I only share indicative ranges here — firm quotes always come directly from Meera or Rohit once they review your garment, quantity, and branding/fabric choices. I've handed your thread over to them now so they can send an exact quote!`,
      shouldHandover: true,
      handoverReason: "Customer requested firm quote — escalated to Meera/Rohit (Rule #1)",
      addedTags,
    };
  }

  // 4. Multi-turn Quantity extraction (handles "60 hoodies" OR bare "30" after bot asked for count)
  const lastBotMsg = [...contact.messages].reverse().find((m) => m.sender === "bot")?.text.toLowerCase() || "";
  const botAskedQty = lastBotMsg.includes("how many pieces") || lastBotMsg.includes("minimum");
  const bareNumMatch = botAskedQty ? text.match(/^\s*(\d+)\s*$/) : null;
  const qtyWithItemMatch = text.match(/\b(\d+)\s*(pcs?|pieces?|t-?shirts?|tees?|polos?|hoodies?|shirts?)\b/);
  const num = qtyWithItemMatch ? Number(qtyWithItemMatch[1]) : bareNumMatch ? Number(bareNumMatch[1]) : null;

  if (num !== null && num > 0) {
    const isBulkContext =
      text.includes("print") ||
      text.includes("embroider") ||
      text.includes("bulk") ||
      text.includes("team") ||
      text.includes("logo") ||
      text.includes("t-shirt") ||
      text.includes("tee") ||
      text.includes("hoodie") ||
      text.includes("polo") ||
      text.includes("staff") ||
      botAskedQty;

    if (num < 25 && isBulkContext) {
      addedTags.push("status:disqualified-under-25");
      return {
        reply:
          `Thanks for letting us know, ${contact.firstName}. Because we stitch and print to order, our minimum for bulk or printed apparel is 25 pieces, so we can't take on a ${num}-piece printed order. If your count reaches 25+ or you'd like individual made-to-measure formal wear, just message us here!`,
        shouldHandover: false,
        addedTags,
      };
    }

    if (num >= 25) {
      const tierPrice = getBulkTierPrice(text, num);
      const printAddon = text.includes("embroider") ? 90 : text.includes("screen") || text.includes("print") ? 40 : 0;
      const rangeNote = tierPrice
        ? `As an indicative guide, that tier is around Rs ${(tierPrice + printAddon).toLocaleString("en-IN")}/pc`
        : `As an indicative guide, bulk tiers run from Rs 290–1,150/pc depending on garment`;

      addedTags.push("type:bulk-corporate", "bot:handed-over");
      return {
        reply:
          `Got it — ${num} pieces! ${rangeNote} (with 1 free design mock-up included; extra revisions Rs 500/round). Firm quotes come from Meera or Rohit, so I've flagged this for Meera right away — she'll reply here during workshop hours (Mon–Sat, 10am–7pm).`,
        shouldHandover: true,
        requalifyBulkQty: num,
        handoverReason: `Bulk quantity confirmed (${num} pcs) — prioritized for Meera`,
        addedTags,
      };
    }
  }

  // 5. Bulk pricing / printing / mock-ups / advance / uniforms
  if (/\b(bulk|corporate|company|team|office|event|college|school|cafe|restaurant|uniforms?|print|printing|screen|embroider|embroidery|mock-?ups?|revisions?|advance|deposit|hoodies?|polos?|round-?necks?|staff shirts?|t-?shirts?)\b/.test(text)) {
    return {
      reply:
        `For 25+ piece bulk orders (corporate tees, cafe/restaurant uniforms, college events, startup hoodies), indicative ranges per piece are: Round-neck Rs 290–420, Polo Rs 440–590, Hoodie Rs 850–1,150, Staff shirt Rs 610–780 (price drops at 50+ and 200+ pcs). Screen print is +Rs 40/pc, embroidery +Rs 90/pc. You get 1 free design mock-up (Rs 500 per extra revision), and production starts after design approval + 50% advance (12–15 working days). How many pieces are you planning?`,
      shouldHandover: false,
      addedTags,
    };
  }

  // 6. Made-to-measure / home visit / fitting
  if (/\b(shirts?|trousers?|blazers?|sherwanis?|occasion|tailor|measure|measurements|home visit|fitting|suits?)\b/.test(text)) {
    return {
      reply:
        `Made-to-measure starts from Rs 1,800 (formal shirt), Rs 2,400 (trousers), Rs 7,500 (blazer), and Rs 12,000 (sherwani/occasion wear) — firm quote from Meera or Rohit after fabric selection. Stitching takes 10 days + 1 fitting session. Home measurement visits in Bengaluru are Rs 300 (waived on orders above Rs 10,000). Would you like a workshop visit or home measurement?`,
      shouldHandover: false,
      addedTags,
    };
  }

  // 7. Delivery / hours / turnaround / workshop info
  if (/\b(deliver|delivery|ship|shipping|courier|outside|bangalore|bengaluru|location|hours|timing|open|sunday|turnaround|how long|who runs|tailors)\b/.test(text)) {
    return {
      reply:
        `Delivery across Bengaluru is free, and we ship all over India via courier at cost. Standard turnaround is 12–15 working days for bulk orders (after design approval & 50% advance) and 10 days + 1 fitting for made-to-measure. Our Bengaluru workshop (run by Meera and Rohit with 9 tailors) is open Mon–Sat, 10:00 AM – 7:00 PM (closed Sunday).`,
      shouldHandover: false,
      addedTags,
    };
  }

  // 8. Human handover request
  if (/\b(human|meera|rohit|call|speak|person|talk to someone)\b/.test(text)) {
    addedTags.push("bot:handed-over");
    return {
      reply:
        `Of course, ${contact.firstName}! I'm passing your conversation to Meera and Rohit right now — they'll message you directly during workshop hours (Mon–Sat, 10am–7pm).`,
      shouldHandover: true,
      handoverReason: "Customer asked for Meera/Rohit",
      addedTags,
    };
  }

  return {
    reply:
      `Thanks for your message, ${contact.firstName}! I can help with indicative pricing, turnaround, or connecting you with Meera and Rohit. Are you looking for a bulk order (25+ pieces) or individual made-to-measure tailoring?`,
    shouldHandover: false,
    addedTags,
  };
}
