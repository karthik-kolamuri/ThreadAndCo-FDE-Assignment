import { spawn } from "child_process";
import assert from "assert";

const server = spawn("npx.cmd", ["next", "start", "-p", "4015"], {
  cwd: process.cwd(),
  stdio: "pipe",
  shell: true,
});

let ready = false;
server.stdout.on("data", (d) => {
  const s = d.toString();
  if (!ready && (s.includes("Ready") || s.includes("4015"))) {
    ready = true;
    setTimeout(runTests, 1000);
  }
});

async function runTests() {
  try {
    // 1. Reset & check seed
    let res = await fetch("http://127.0.0.1:4015/api/crm", { method: "DELETE" });
    assert.strictEqual(res.status, 200);
    let data = await res.json();
    assert.strictEqual(data.contacts.length, 3);

    // 2. Simulate 23:00 IST Quiet Hours
    res = await fetch("http://127.0.0.1:4015/api/crm", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ simulatedIstHour: 23 }),
    });
    data = await res.json();
    assert.strictEqual(data.quietStatus.isQuiet, true);

    // 3. Submit Bulk 60 pcs Rush at 11 PM IST -> Meera Alert sent, Customer WA/Email queued!
    res = await fetch("http://127.0.0.1:4015/api/enquiries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        firstName: "Asha",
        phone: "+91 98000 11111",
        email: "asha@corp.in",
        enquiryType: "Bulk / Corporate Order",
        garmentType: "Hoodie",
        estimatedQuantity: 60,
        brandingNeeded: "Embroidery",
        timelineUrgency: "Rush (7–10 days)",
        deliveryLocation: "Bengaluru",
        companyOrEventName: "Corp Offsite",
      }),
    });
    assert.strictEqual(res.status, 200);
    const bulkResult = await res.json();
    assert.strictEqual(bulkResult.contact.stage, "Priority — Bulk / Rush");
    assert.ok(bulkResult.contact.tags.includes("type:bulk-corporate"));
    assert.ok(bulkResult.contact.tags.includes("priority:rush"));

    const meeraAlert = bulkResult.outboxItems.find((m) => m.channel === "internal_alert");
    const waMsg = bulkResult.outboxItems.find((m) => m.channel === "whatsapp");
    assert.strictEqual(meeraAlert.status, "sent");
    assert.strictEqual(waMsg.status, "queued_quiet_hours");
    assert.ok(!waMsg.body.includes("{{contact.") && !waMsg.body.includes("{{estimate."));

    // 4. Release at 08:00 AM IST -> queued message dispatches!
    res = await fetch("http://127.0.0.1:4015/api/crm", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ simulatedIstHour: 8 }),
    });
    data = await res.json();
    assert.strictEqual(data.quietStatus.isQuiet, false);
    assert.strictEqual(data.outbox.filter((m) => m.status === "queued_quiet_hours").length, 0);

    // 5. Deduplication guard test (repeat submit within 10 min)
    res = await fetch("http://127.0.0.1:4015/api/enquiries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        firstName: "Asha",
        phone: "+91 98000 11111",
        email: "asha@corp.in",
        enquiryType: "Bulk / Corporate Order",
        garmentType: "Hoodie",
        estimatedQuantity: 70,
        brandingNeeded: "Embroidery",
        timelineUrgency: "Rush (7–10 days)",
      }),
    });
    const dedupRes = await res.json();
    assert.strictEqual(dedupRes.deduplicated, true);

    // 6. Submit <25 pcs -> Disqualified politely, then RE-QUALIFY on WhatsApp!
    res = await fetch("http://127.0.0.1:4015/api/enquiries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        firstName: "Dev",
        phone: "+91 98000 22222",
        email: "dev@test.in",
        enquiryType: "Bulk / Corporate Order",
        garmentType: "Round-neck T-shirt",
        estimatedQuantity: 10,
        brandingNeeded: "Screen Print",
        timelineUrgency: "Standard (2+ weeks)",
      }),
    });
    const smallResult = await res.json();
    assert.strictEqual(smallResult.contact.stage, "Not a Fit / Closed");

    res = await fetch("http://127.0.0.1:4015/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contactId: smallResult.contact.id,
        message: "Actually we need 60 hoodies for our team",
        mode: "customer",
      }),
    });
    const requalRes = await res.json();
    assert.strictEqual(requalRes.requalified, true);
    assert.strictEqual(requalRes.contact.stage, "Priority — Bulk / Rush");

    // 7. Firm quote / human takeover locks AI bot permanently
    res = await fetch("http://127.0.0.1:4015/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contactId: requalRes.contact.id, message: "Hi Dev, Meera here!", mode: "human" }),
    });
    const humanRes = await res.json();
    assert.strictEqual(humanRes.botPaused, true);

    res = await fetch("http://127.0.0.1:4015/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contactId: requalRes.contact.id, message: "Thanks!", mode: "customer" }),
    });
    const silentRes = await res.json();
    assert.strictEqual(silentRes.botReplied, false);

    // 8. Cold WhatsApp Lead + multi-turn bare numeric reply ("30")
    res = await fetch("http://127.0.0.1:4015/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "new_cold_whatsapp",
        firstName: "ColdLead",
        phone: "+91 98111 22222",
        message: "Hi, how much for hoodies?",
        mode: "customer",
      }),
    });
    const cold1 = await res.json();
    assert.strictEqual(cold1.botReplied, true);

    res = await fetch("http://127.0.0.1:4015/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contactId: cold1.contact.id, message: "30", mode: "customer" }),
    });
    const cold2 = await res.json();
    assert.strictEqual(cold2.requalified, true);
    assert.strictEqual(cold2.contact.stage, "Priority — Bulk / Rush");

    // Reset back to clean seeded state
    await fetch("http://127.0.0.1:4015/api/crm", { method: "DELETE" });
    console.log("ALL CENTRALIZED E2E TESTS PASSED!");
    server.kill();
    process.exit(0);
  } catch (err) {
    console.error("TEST FAILED:", err);
    server.kill();
    process.exit(1);
  }
}

setTimeout(() => {
  console.error("Timed out waiting for server");
  server.kill();
  process.exit(1);
}, 25000);
