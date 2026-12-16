"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ContactRecord, OutboxMessage, WorkflowExecutionLog } from "@/lib/types";

function ThankYouContent() {
  const params = useSearchParams();
  const id = params.get("id");
  const [contact, setContact] = useState<ContactRecord | null>(null);
  const [log, setLog] = useState<WorkflowExecutionLog | null>(null);
  const [messages, setMessages] = useState<OutboxMessage[]>([]);

  useEffect(() => {
    fetch("/api/crm")
      .then((r) => r.json())
      .then((data) => {
        const found = id
          ? data.contacts?.find((c: ContactRecord) => c.id === id)
          : data.contacts?.[0];
        if (found) {
          setContact(found);
          setLog(data.workflowLogs?.find((l: WorkflowExecutionLog) => l.contactId === found.id) || null);
          setMessages(data.outbox?.filter((m: OutboxMessage) => m.contactId === found.id) || []);
        }
      });
  }, [id]);

  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <div className="rounded-2xl border border-[#e4dcd0] bg-white p-6 shadow-sm sm:p-8">
        <span className="inline-block rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
          Enquiry Received
        </span>
        <h1 className="mt-3 text-3xl font-bold text-[#181512]">
          Thank you{contact ? `, ${contact.firstName}` : ""}!
        </h1>
        <p className="mt-2.5 text-sm text-[#574f46]">
          Our Bengaluru workshop (Mon–Sat, 10:00 AM – 7:00 PM IST) has logged your request.
          {log?.quietHoursApplied
            ? " Because it is currently between 9:00 PM and 8:00 AM IST, your automated WhatsApp & Email update is queued for 8:00 AM IST."
            : " Your automated WhatsApp & Email update has been dispatched."}
        </p>

        {contact && log && (
          <div className="mt-6 rounded-xl border border-[#e4dcd0] bg-[#f8f5f0] p-5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#9a4b26]">
              Centralized Workflow Execution
            </h2>
            <div className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
              <p>
                <strong>Branch:</strong> {log.branch}
              </p>
              <p>
                <strong>Pipeline Stage:</strong> {contact.stage}
              </p>
              <p className="sm:col-span-2">
                <strong>Tags Applied:</strong> {contact.tags.join(", ")}
              </p>
            </div>

            {messages.length > 0 && (
              <div className="mt-4 space-y-2 border-t border-[#e4dcd0] pt-3">
                {messages.map((m) => (
                  <div key={m.id} className="rounded-lg border border-[#e4dcd0] bg-white p-3 text-xs">
                    <div className="flex items-center justify-between font-bold">
                      <span>
                        {m.channel === "internal_alert"
                          ? "Meera Internal Alert"
                          : m.channel === "whatsapp"
                            ? "WhatsApp (SMS)"
                            : "Email"}
                      </span>
                      <span className={m.status === "queued_quiet_hours" ? "text-amber-700" : "text-emerald-700"}>
                        {m.status === "queued_quiet_hours" ? m.scheduledForLabel : "Sent"}
                      </span>
                    </div>
                    <p className="mt-1 whitespace-pre-line text-[#574f46]">{m.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href={contact ? `/crm?id=${encodeURIComponent(contact.id)}` : "/crm"}
            className="rounded-lg bg-[#181512] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#322c26]"
          >
            Open in Central Operations Hub →
          </Link>
          <Link
            href="/"
            className="rounded-lg border border-[#d6ccbc] bg-white px-5 py-2.5 text-sm font-semibold text-[#443d35] hover:bg-[#f8f5f0]"
          >
            Submit Another Enquiry
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function ThankYouPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-sm text-[#6b6257]">Loading confirmation...</div>}>
      <ThankYouContent />
    </Suspense>
  );
}
