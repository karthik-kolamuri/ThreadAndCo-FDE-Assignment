"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ContactRecord, OutboxMessage, PipelineStage, WorkflowExecutionLog } from "@/lib/types";

interface CrmResponse {
  simulatedIstHour: number | null;
  quietStatus: { isQuiet: boolean; clockLabel: string };
  contacts: ContactRecord[];
  outbox: OutboxMessage[];
  workflowLogs: WorkflowExecutionLog[];
}

const STAGES: PipelineStage[] = [
  "New Enquiry",
  "Priority — Bulk / Rush",
  "Qualifying (Bot / WhatsApp)",
  "Human Review / Quoting",
  "Won (50% Advance / Confirmed)",
  "Not a Fit / Closed",
];

function OperationsHubContent() {
  const params = useSearchParams();
  const initialId = params.get("id");

  const [data, setData] = useState<CrmResponse | null>(null);
  const [hubView, setHubView] = useState<"workspace" | "kanban" | "contacts" | "botkb" | "builddoc">("workspace");
  const [selectedId, setSelectedId] = useState<string>("");
  const [filter, setFilter] = useState<"all" | "priority" | "mtm" | "closed">("all");
  const [chatInput, setChatInput] = useState("");
  const [chatMode, setChatMode] = useState<"customer" | "human">("customer");
  const [quoteInput, setQuoteInput] = useState("");
  const [sending, setSending] = useState(false);

  const startColdWhatsapp = async () => {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "new_cold_whatsapp",
        firstName: "Siddharth (WhatsApp)",
        phone: "+91 98801 77442",
        message: "Hi, how much for startup hoodies?",
        mode: "customer",
      }),
    });
    const json = await res.json();
    await load();
    if (json.contact?.id) {
      setSelectedId(json.contact.id);
      setHubView("workspace");
    }
  };

  const load = async () => {
    const res = await fetch("/api/crm");
    const json: CrmResponse = await res.json();
    setData(json);
    setSelectedId((prev) => prev || initialId || json.contacts[0]?.id || "");
  };

  useEffect(() => {
    load();
  }, []);

  const setClock = async (hour: number | null) => {
    const res = await fetch("/api/crm", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ simulatedIstHour: hour }),
    });
    setData(await res.json());
  };

  const moveStage = async (contactId: string, stage: PipelineStage) => {
    const res = await fetch("/api/crm", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contactId, stage }),
    });
    setData(await res.json());
  };

  const sendFirmQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quoteInput.trim() || !activeContact) return;
    const res = await fetch("/api/crm", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contactId: activeContact.id, firmQuote: quoteInput }),
    });
    setData(await res.json());
    setQuoteInput("");
  };

  const resetDemo = async () => {
    const res = await fetch("/api/crm", { method: "DELETE" });
    const json: CrmResponse = await res.json();
    setData(json);
    setSelectedId(json.contacts[0]?.id || "");
  };

  const sendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !activeContact) return;
    setSending(true);
    await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contactId: activeContact.id, message: chatInput, mode: chatMode }),
    });
    setChatInput("");
    await load();
    setSending(false);
  };

  const filteredContacts = useMemo(() => {
    if (!data) return [];
    return data.contacts.filter((c) => {
      if (filter === "priority") return c.stage === "Priority — Bulk / Rush";
      if (filter === "mtm") return c.customFields.enquiryType === "Individual Made-to-Measure";
      if (filter === "closed") return c.stage === "Not a Fit / Closed";
      return true;
    });
  }, [data, filter]);

  if (!data) {
    return <div className="p-12 text-center text-sm text-[#6b6257]">Loading Central Operations Hub...</div>;
  }

  const activeContact = data.contacts.find((c) => c.id === selectedId) || data.contacts[0];
  const activeLog = activeContact
    ? data.workflowLogs.find((l) => l.contactId === activeContact.id)
    : undefined;
  const activeOutbox = activeContact
    ? data.outbox.filter((m) => m.contactId === activeContact.id)
    : [];

  const priorityCount = data.contacts.filter((c) => c.stage === "Priority — Bulk / Rush").length;
  const queuedCount = data.outbox.filter((m) => m.status === "queued_quiet_hours").length;

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      {/* Top Centralized Command Bar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#e4dcd0] bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <h1 className="text-lg font-bold text-[#181512]">Central Operations Hub</h1>
            <p className="text-xs text-[#6b6257]">
              Clock: <strong>{data.quietStatus.clockLabel}</strong> ·{" "}
              <span className={data.quietStatus.isQuiet ? "font-bold text-amber-700" : "font-bold text-emerald-700"}>
                {data.quietStatus.isQuiet
                  ? "QUIET HOURS (9 PM – 8 AM): Customer messages queued"
                  : "OPEN WINDOW (8 AM – 9 PM): Immediate delivery"}
              </span>
            </p>
          </div>
          <div className="flex gap-2 text-xs">
            <span className="rounded-lg bg-[#fbf5ee] px-2.5 py-1 font-semibold text-[#9a4b26]">
              {priorityCount} Priority Bulk/Rush
            </span>
            <span className="rounded-lg bg-amber-50 px-2.5 py-1 font-semibold text-amber-800">
              {queuedCount} Queued (8 AM)
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setClock(null)}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
              data.simulatedIstHour === null ? "bg-[#181512] text-white" : "border border-[#d6ccbc] bg-[#f8f5f0]"
            }`}
          >
            Live IST
          </button>
          <button
            type="button"
            onClick={() => setClock(23)}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
              data.simulatedIstHour === 23 ? "bg-amber-700 text-white" : "border border-[#d6ccbc] bg-[#f8f5f0]"
            }`}
          >
            Test 11 PM IST (Quiet)
          </button>
          <button
            type="button"
            onClick={() => setClock(8)}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
              data.simulatedIstHour === 8 ? "bg-emerald-700 text-white" : "border border-[#d6ccbc] bg-[#f8f5f0]"
            }`}
          >
            Release 8 AM IST
          </button>
          <button
            type="button"
            onClick={resetDemo}
            className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
          >
            Reset
          </button>
        </div>
      </div>

      {/* Sub-Navigation Views inside Central Operations Hub */}
      <div className="mb-5 flex flex-wrap gap-2">
        {[
          { id: "workspace", label: "3-Column Inbox & AI Inspector" },
          { id: "kanban", label: "Pipeline Kanban Board" },
          { id: "contacts", label: `Contacts & Custom Fields (${data.contacts.length})` },
          { id: "botkb", label: "Bot Knowledge Base & Rules" },
          { id: "builddoc", label: "Build Document & Part 5 Analysis" },
        ].map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => setHubView(v.id as typeof hubView)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              hubView === v.id
                ? "bg-[#9a4b26] text-white shadow-xs"
                : "border border-[#e4dcd0] bg-white text-[#443d35] hover:bg-[#efe8dc]"
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>

      {/* VIEW 1: Unified 3-Column Master-Detail Workspace */}
      {hubView === "workspace" && (
      <div className="grid gap-5 lg:grid-cols-12">
        {/* LEFT RAIL: Priority Queue & Contacts */}
        <section className="rounded-2xl border border-[#e4dcd0] bg-white p-4 lg:col-span-3">
          <button
            type="button"
            onClick={startColdWhatsapp}
            className="mb-3 w-full rounded-xl border border-dashed border-[#9a4b26] bg-[#fbf5ee] px-3 py-2 text-xs font-bold text-[#9a4b26] transition hover:bg-[#f3e6d6]"
          >
            + Simulate Cold WhatsApp Lead
          </button>
          <div className="mb-3 flex flex-wrap gap-1">
            {(
              [
                { id: "all", label: "All" },
                { id: "priority", label: "Priority" },
                { id: "mtm", label: "MTM" },
                { id: "closed", label: "Closed" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                  filter === f.id ? "bg-[#9a4b26] text-white" : "bg-[#f8f5f0] text-[#574f46]"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            {filteredContacts.map((c) => {
              const isSelected = activeContact?.id === c.id;
              const isPriority = c.stage === "Priority — Bulk / Rush";
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full rounded-xl border p-3 text-left transition ${
                    isSelected
                      ? "border-[#9a4b26] bg-[#fbf5ee] ring-1 ring-[#9a4b26]"
                      : "border-[#e4dcd0] bg-white hover:bg-[#f8f5f0]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-sm text-[#181512]">{c.firstName}</span>
                    {isPriority && (
                      <span className="rounded bg-[#9a4b26] px-1.5 py-0.5 text-[10px] font-bold text-white">
                        &lt;1hr SLA
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-[#574f46]">
                    {c.customFields.garmentType} · {c.customFields.estimatedQuantity} pcs
                  </p>
                  <div className="mt-2 flex items-center justify-between text-[10px]">
                    <span className="font-semibold text-[#6b6257]">{c.stage}</span>
                    <span className={c.botActive ? "text-emerald-700 font-bold" : "text-amber-700 font-bold"}>
                      {c.botActive ? "AI Active" : "Human"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* CENTER STAGE: Live WhatsApp & Conversation AI */}
        {activeContact && (
          <section className="flex flex-col rounded-2xl border border-[#e4dcd0] bg-white lg:col-span-5">
            <div className="border-b border-[#e4dcd0] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-bold text-[#181512]">
                    {activeContact.firstName} · {activeContact.phone}
                  </h2>
                  <p className="text-xs text-[#6b6257]">
                    {activeContact.botActive
                      ? "Conversation AI is active (WhatsApp via GoGHL.ai)"
                      : `Bot paused (${activeContact.handoverReason || "Human took over"})`}
                  </p>
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setChatMode("customer")}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                      chatMode === "customer" ? "bg-[#9a4b26] text-white" : "bg-[#f8f5f0] text-[#443d35]"
                    }`}
                  >
                    Customer
                  </button>
                  <button
                    type="button"
                    onClick={() => setChatMode("human")}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                      chatMode === "human" ? "bg-[#181512] text-white" : "bg-[#f8f5f0] text-[#443d35]"
                    }`}
                  >
                    Meera (Stops Bot)
                  </button>
                </div>
              </div>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto bg-[#f8f5f0] p-4" style={{ minHeight: "360px", maxHeight: "460px" }}>
              {activeContact.messages.length === 0 && (
                <p className="py-12 text-center text-xs text-[#6b6257]">
                  Outbound WhatsApp is queued for 08:00 AM IST (Quiet Hours active).
                </p>
              )}
              {activeContact.messages.map((m) => (
                <div key={m.id} className={`flex flex-col ${m.sender === "customer" ? "items-start" : "items-end"}`}>
                  <span className="mb-1 text-[10px] font-semibold text-[#6b6257]">{m.senderName}</span>
                  <div
                    className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                      m.sender === "customer"
                        ? "border border-[#e4dcd0] bg-white text-[#181512]"
                        : m.sender === "human"
                          ? "bg-[#181512] text-white"
                          : "bg-[#9a4b26] text-white"
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-[#e4dcd0] p-3 space-y-2">
              <div className="flex flex-wrap gap-1">
                {[
                  "Do you do alterations?",
                  "Actually we need 60 hoodies",
                  "Can you rush this in 4 days?",
                  "What is the final exact price?",
                ].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => {
                      setChatMode("customer");
                      setChatInput(q);
                    }}
                    className="rounded-full border border-[#dfd5c5] bg-[#f8f5f0] px-2.5 py-1 text-[10px] font-medium text-[#443d35] hover:bg-[#ece4d8]"
                  >
                    {q}
                  </button>
                ))}
              </div>
              <form onSubmit={sendChat} className="flex gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={
                    chatMode === "customer"
                      ? "Simulate customer WhatsApp reply..."
                      : "Reply as Meera (locks AI bot off)..."
                  }
                  className="flex-1 rounded-lg border border-[#d6ccbc] px-3 py-2 text-xs outline-none focus:border-[#9a4b26]"
                />
                <button
                  type="submit"
                  disabled={sending}
                  className="rounded-lg bg-[#181512] px-4 py-2 text-xs font-semibold text-white hover:bg-[#322c26]"
                >
                  Send
                </button>
              </form>
            </div>
          </section>
        )}

        {/* RIGHT INSPECTOR: Pipeline, Meera Firm Quote, Workflow Trace & Outbox */}
        {activeContact && (
          <section className="space-y-4 lg:col-span-4">
            <div className="rounded-2xl border border-[#e4dcd0] bg-white p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#9a4b26]">
                Pipeline &amp; Meera Actions
              </h3>
              <label className="mt-2 block text-[11px] font-semibold text-[#574f46]">Stage</label>
              <select
                value={activeContact.stage}
                onChange={(e) => moveStage(activeContact.id, e.target.value as PipelineStage)}
                className="mt-1 w-full rounded-lg border border-[#d6ccbc] bg-[#f8f5f0] px-2.5 py-2 text-xs font-semibold"
              >
                {STAGES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <form onSubmit={sendFirmQuote} className="mt-3 flex gap-1.5">
                <input
                  type="text"
                  value={quoteInput}
                  onChange={(e) => setQuoteInput(e.target.value)}
                  placeholder="Send Firm Quote (e.g. Rs 510/pc)"
                  className="flex-1 rounded-lg border border-[#d6ccbc] px-2.5 py-1.5 text-xs outline-none focus:border-[#9a4b26]"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[#9a4b26] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#7d3b1d]"
                >
                  Quote
                </button>
              </form>

              <div className="mt-3 flex flex-wrap gap-1">
                {activeContact.tags.map((t) => (
                  <span key={t} className="rounded bg-[#f3ece1] px-2 py-0.5 text-[10px] font-semibold text-[#574f46]">
                    {t}
                  </span>
                ))}
              </div>
            </div>

            {activeLog && (
              <div className="rounded-2xl border border-[#e4dcd0] bg-white p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#181512]">
                  WF-01 Execution Trace
                </h3>
                <p className="mt-1 text-[11px] text-[#6b6257]">{activeLog.branch}</p>
                <ol className="mt-2 space-y-1 text-[11px] text-[#443d35]">
                  {activeLog.stepsExecuted.map((s, i) => (
                    <li key={i}>
                      <span className="mr-1.5 font-bold text-[#9a4b26]">{i + 1}.</span>
                      {s}
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <div className="rounded-2xl border border-[#e4dcd0] bg-white p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#181512]">
                Outbox &amp; Meera Alerts ({activeOutbox.length})
              </h3>
              <div className="mt-2 space-y-2 max-h-60 overflow-y-auto">
                {activeOutbox.map((m) => (
                  <div key={m.id} className="rounded-lg border border-[#e4dcd0] bg-[#f8f5f0] p-2.5 text-[11px]">
                    <div className="flex items-center justify-between font-bold">
                      <span>
                        {m.channel === "internal_alert" ? "Meera Alert" : m.channel.toUpperCase()}
                      </span>
                      <span className={m.status === "queued_quiet_hours" ? "text-amber-700" : "text-emerald-700"}>
                        {m.status === "queued_quiet_hours" ? m.scheduledForLabel : "Sent"}
                      </span>
                    </div>
                    <p className="mt-1 whitespace-pre-line text-[#574f46]">{m.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
      </div>
      )}

      {/* VIEW 2: Pipeline Kanban Board */}
      {hubView === "kanban" && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {STAGES.map((stage) => {
            const items = data.contacts.filter((c) => c.stage === stage);
            return (
              <div key={stage} className="rounded-2xl border border-[#e4dcd0] bg-[#f3ece1] p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#181512]">{stage}</h2>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-[#9a4b26]">
                    {items.length}
                  </span>
                </div>
                <div className="space-y-3">
                  {items.length === 0 && <p className="py-6 text-center text-xs text-[#6b6257]">Empty stage</p>}
                  {items.map((c) => (
                    <div key={c.id} className="rounded-xl border border-[#e4dcd0] bg-white p-3.5 shadow-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-bold text-sm text-[#181512]">{c.firstName}</h3>
                          <p className="text-xs text-[#574f46]">
                            {c.customFields.garmentType} · {c.customFields.estimatedQuantity} pcs
                          </p>
                          <p className="mt-1 text-[11px] font-semibold text-[#9a4b26]">
                            {c.indicativeEstimate.indicativeTotalRangeLabel}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedId(c.id);
                            setHubView("workspace");
                          }}
                          className="rounded-lg bg-[#f8f5f0] px-2 py-1 text-[11px] font-semibold text-[#181512] hover:bg-[#ece4d8]"
                        >
                          Open
                        </button>
                      </div>
                      <select
                        value={c.stage}
                        onChange={(e) => moveStage(c.id, e.target.value as PipelineStage)}
                        className="mt-3 w-full rounded-lg border border-[#dfd5c5] bg-[#f8f5f0] px-2 py-1.5 text-xs"
                      >
                        {STAGES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* VIEW 3: Contacts & Custom Fields Directory */}
      {hubView === "contacts" && (
        <div className="overflow-x-auto rounded-2xl border border-[#e4dcd0] bg-white p-5 shadow-xs">
          <h2 className="text-base font-bold text-[#181512]">CRM Contacts &amp; Real Custom Fields</h2>
          <table className="mt-4 w-full text-left text-xs text-[#443d35]">
            <thead>
              <tr className="border-b border-[#efe8dc] uppercase text-[#6b6257]">
                <th className="py-2 pr-3">Contact</th>
                <th className="py-2 pr-3">Enquiry Type</th>
                <th className="py-2 pr-3">Garment &amp; Qty</th>
                <th className="py-2 pr-3">Branding / Timeline</th>
                <th className="py-2 pr-3">Stage</th>
                <th className="py-2">Tags</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f3eee5]">
              {data.contacts.map((c) => (
                <tr key={c.id} className="hover:bg-[#faf7f2]">
                  <td className="py-3 pr-3">
                    <span className="block font-bold text-[#181512]">{c.firstName}</span>
                    <span className="text-[11px] text-[#6b6257]">{c.phone}</span>
                  </td>
                  <td className="py-3 pr-3">{c.customFields.enquiryType}</td>
                  <td className="py-3 pr-3">
                    {c.customFields.garmentType} ({c.customFields.estimatedQuantity} pcs)
                  </td>
                  <td className="py-3 pr-3">
                    {c.customFields.brandingNeeded} · {c.customFields.timelineUrgency}
                  </td>
                  <td className="py-3 pr-3 font-semibold text-[#9a4b26]">{c.stage}</td>
                  <td className="py-3">
                    <div className="flex flex-wrap gap-1">
                      {c.tags.map((t) => (
                        <span key={t} className="rounded bg-[#f3ece1] px-1.5 py-0.5 text-[10px]">
                          {t}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* VIEW 4: Bot Knowledge Base & Meera's 5 Rules */}
      {hubView === "botkb" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-[#e4dcd0] bg-white p-6">
            <h2 className="text-base font-bold text-[#181512]">Meera&apos;s 5 Non-Negotiable Rules (Enforced in Code)</h2>
            <ol className="mt-4 space-y-3 text-xs text-[#443d35]">
              <li><strong>1. Never quote a final price automatically:</strong> Indicative ranges only; firm quotes come exclusively from Meera or Rohit.</li>
              <li><strong>2. Polite decline under 25 printed pcs:</strong> Never ignored; routed to <code>Not a Fit / Closed</code> with a friendly WhatsApp explanation.</li>
              <li><strong>3. Corporate &amp; bulk reach a human faster:</strong> Immediate internal alert to Meera + <code>Priority — Bulk / Rush</code> stage (&lt;1 hr SLA).</li>
              <li><strong>4. Zero customer messages 9:00 PM – 8:00 AM IST:</strong> Enforced by <code>evaluateQuietHours()</code> before every outbound customer WhatsApp &amp; Email.</li>
              <li><strong>5. Rush jobs always go to a human:</strong> +30% extra, min 7 days — bot &amp; workflow never promise a rush timeline; always escalates to Meera.</li>
            </ol>
          </div>
          <div className="rounded-2xl border border-[#e4dcd0] bg-white p-6">
            <h2 className="text-base font-bold text-[#181512]">What the Bot Deliberately Will NOT Attempt</h2>
            <ul className="mt-4 space-y-2.5 text-xs text-[#443d35]">
              <li>• <strong>No firm quoting / discounting:</strong> Prevents anchor disputes before Meera inspects fabric and artwork.</li>
              <li>• <strong>No rush capacity promises:</strong> Only Meera knows the 9 tailors&apos; live floor load.</li>
              <li>• <strong>No text-based body measurements:</strong> Belongs in-person at the workshop or via Rs 300 home visit (waived &gt; Rs 10,000).</li>
              <li>• <strong>Stops immediately on human takeover:</strong> Once Meera sends a manual reply or firm quote, <code>botActive</code> locks to <code>false</code>.</li>
            </ul>
          </div>
        </div>
      )}

      {/* VIEW 4: Part 5 Edge-Cases & Part 6 Build Document */}
      {hubView === "builddoc" && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#e4dcd0] bg-white p-6">
            <h2 className="text-base font-bold text-[#181512]">Part 1 — Custom Fields Included vs. Deliberately Omitted</h2>
            <p className="mt-2 text-xs text-[#443d35]">
              <strong>Included:</strong> <code>Enquiry Type</code>, <code>Garment Type</code>, <code>Estimated Quantity</code>, <code>Branding Needed</code>, <code>Timeline / Urgency</code>, <code>Delivery Location</code>, <code>Home Visit Requested</code>, and <code>Company / Event Name</code> — enough to classify Bulk (&gt;=25) vs. MTM vs. Disqualified in seconds without losing cold leads.
            </p>
            <p className="mt-2 text-xs text-[#443d35]">
              <strong>Deliberately Left Out:</strong> Chest/waist measurements (most leads don&apos;t know them cold), street address (only needed at dispatch), artwork upload (often pending HR approval), and exact budget (avoids anchoring before Meera quotes).
            </p>
          </div>

          <div className="rounded-2xl border border-[#e4dcd0] bg-white p-6">
            <h2 className="text-base font-bold text-[#181512]">Part 5 — Ranked Production Failure Modes &amp; Safeguards</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs text-[#443d35]">
                <thead>
                  <tr className="border-b border-[#efe8dc] uppercase text-[#6b6257]">
                    <th className="py-2 pr-3">Rank</th>
                    <th className="py-2 pr-3">Failure Mode</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">How Handled</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f3eee5]">
                  <tr>
                    <td className="py-2.5 pr-3 font-bold">1</td>
                    <td className="py-2.5 pr-3">Lead enters &lt;25 pcs on form, then clarifies 50+ pcs on WhatsApp</td>
                    <td className="py-2.5 pr-3 font-bold text-emerald-700">Built</td>
                    <td className="py-2.5">Bot detects 25+ qty in chat, auto-requalifies to <code>Priority — Bulk / Rush</code>, and alerts Meera.</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 font-bold">2</td>
                    <td className="py-2.5 pr-3">Quiet hours running in UTC/US timezone instead of IST</td>
                    <td className="py-2.5 pr-3 font-bold text-emerald-700">Built</td>
                    <td className="py-2.5">Explicit <code>Asia/Kolkata</code> evaluation + simulated 11 PM IST &amp; 8 AM release verification.</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 font-bold">3</td>
                    <td className="py-2.5 pr-3">Bot keeps replying after Meera takes over manually</td>
                    <td className="py-2.5 pr-3 font-bold text-emerald-700">Built</td>
                    <td className="py-2.5">Manual reply or Firm Quote action permanently sets <code>botActive = false</code> + <code>human:active</code>.</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 font-bold">4</td>
                    <td className="py-2.5 pr-3">Double-submit / rapid repeat submission creates duplicate leads</td>
                    <td className="py-2.5 pr-3 font-bold text-emerald-700">Built</td>
                    <td className="py-2.5">10-minute phone/email deduplication merges into existing contact instead of duplicating.</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 font-bold">5</td>
                    <td className="py-2.5 pr-3">WhatsApp bridge disconnect (GoGHL.ai trial / session expiry)</td>
                    <td className="py-2.5 pr-3 font-bold text-amber-700">Documented</td>
                    <td className="py-2.5">Email fallback stays active on Branches B &amp; C; monitor delivery logs &amp; upgrade to Meta Cloud API.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#e4dcd0] bg-white p-6">
              <h2 className="text-base font-bold text-[#181512]">Decisions That Could Have Gone Another Way</h2>
              <ul className="mt-3 space-y-2 text-xs text-[#443d35]">
                <li>• <strong>Number input vs. Tier dropdown for Quantity:</strong> Kept numeric input so &lt;25 pcs enquiries can still submit and receive an instant polite decline instead of bouncing silently.</li>
                <li>• <strong>Quiet hours on customer steps vs. whole workflow:</strong> Placed the 8 AM–9 PM guard before customer SMS/Email &amp; bot replies so Meera&apos;s internal priority alert still arrives immediately.</li>
                <li>• <strong>Keep bot active on &lt;25 decline:</strong> Allows WhatsApp auto-requalification if a customer later replies with 25+ pieces.</li>
              </ul>
            </div>

            <div className="rounded-2xl border border-[#e4dcd0] bg-white p-6">
              <h2 className="text-base font-bold text-[#181512]">Explicit Assumptions &amp; V2 Roadmap</h2>
              <ul className="mt-3 space-y-2 text-xs text-[#443d35]">
                <li>• <strong>Assumption 1:</strong> Rush rules (+30%, min 7 days) apply to both bulk and individual MTM enquiries.</li>
                <li>• <strong>Assumption 2:</strong> Automated daytime acknowledgements (with Mon–Sat workshop hours notice) are fine on Sundays, while Meera follows up Monday morning.</li>
                <li>• <strong>Deliberately Left Out (V2):</strong> 50% advance payment links (require firm quote first), Rs 500 mock-up revision invoicing, and 10-day fitting reminder SMS.</li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

export default function CrmPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-sm text-[#6b6257]">Loading Operations Hub...</div>}>
      <OperationsHubContent />
    </Suspense>
  );
}
