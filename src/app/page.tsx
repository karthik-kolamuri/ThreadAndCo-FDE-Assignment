"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { computeIndicativeEstimate } from "@/lib/pricing";
import {
  BrandingNeeded,
  DeliveryLocation,
  EnquiryType,
  GarmentType,
  TimelineUrgency,
} from "@/lib/types";

const BULK_GARMENTS: GarmentType[] = [
  "Round-neck T-shirt",
  "Polo T-shirt",
  "Hoodie",
  "Staff Shirt (Formal)",
];

const MTM_GARMENTS: GarmentType[] = [
  "Formal Shirt",
  "Trousers",
  "Blazer",
  "Sherwani / Occasion Wear",
];

export default function LandingPage() {
  const router = useRouter();
  const [firstName, setFirstName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [enquiryType, setEnquiryType] = useState<EnquiryType>("Bulk / Corporate Order");
  const [garmentType, setGarmentType] = useState<GarmentType>("Polo T-shirt");
  const [estimatedQuantity, setEstimatedQuantity] = useState<number>(50);
  const [brandingNeeded, setBrandingNeeded] = useState<BrandingNeeded>("Embroidery");
  const [timelineUrgency, setTimelineUrgency] = useState<TimelineUrgency>("Standard (2+ weeks)");
  const [deliveryLocation, setDeliveryLocation] = useState<DeliveryLocation>("Bengaluru");
  const [homeVisitRequested, setHomeVisitRequested] = useState<boolean>(false);
  const [companyOrEventName, setCompanyOrEventName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const switchType = (nextType: EnquiryType) => {
    setEnquiryType(nextType);
    if (nextType === "Bulk / Corporate Order") {
      setGarmentType("Polo T-shirt");
      setEstimatedQuantity(50);
      setBrandingNeeded("Embroidery");
      setHomeVisitRequested(false);
    } else if (nextType === "Individual Made-to-Measure") {
      setGarmentType("Blazer");
      setEstimatedQuantity(1);
      setBrandingNeeded("None (Plain / Tailored)");
    } else {
      setGarmentType("Not listed");
      setEstimatedQuantity(1);
      setBrandingNeeded("None (Plain / Tailored)");
      setHomeVisitRequested(false);
    }
  };

  const applyPreset = (preset: "bulk" | "mtm" | "under25") => {
    if (preset === "bulk") {
      setFirstName("Vikram");
      setPhone("+91 98451 22334");
      setEmail("vikram@bengalurutech.in");
      setEnquiryType("Bulk / Corporate Order");
      setGarmentType("Polo T-shirt");
      setEstimatedQuantity(60);
      setBrandingNeeded("Embroidery");
      setTimelineUrgency("Rush (7–10 days)");
      setDeliveryLocation("Bengaluru");
      setHomeVisitRequested(false);
      setCompanyOrEventName("Bengaluru Tech Summit");
    } else if (preset === "mtm") {
      setFirstName("Neha");
      setPhone("+91 99002 77881");
      setEmail("neha.rao@gmail.com");
      setEnquiryType("Individual Made-to-Measure");
      setGarmentType("Sherwani / Occasion Wear");
      setEstimatedQuantity(1);
      setBrandingNeeded("None (Plain / Tailored)");
      setTimelineUrgency("Standard (2+ weeks)");
      setDeliveryLocation("Bengaluru");
      setHomeVisitRequested(true);
      setCompanyOrEventName("");
    } else {
      setFirstName("Kabir");
      setPhone("+91 97400 55667");
      setEmail("kabir.m@outlook.com");
      setEnquiryType("Bulk / Corporate Order");
      setGarmentType("Round-neck T-shirt");
      setEstimatedQuantity(12);
      setBrandingNeeded("Screen Print");
      setTimelineUrgency("Standard (2+ weeks)");
      setDeliveryLocation("Bengaluru");
      setHomeVisitRequested(false);
      setCompanyOrEventName("College Club");
    }
  };

  const liveEstimate = useMemo(
    () =>
      computeIndicativeEstimate({
        enquiryType,
        garmentType,
        estimatedQuantity: Math.max(1, Number(estimatedQuantity) || 1),
        brandingNeeded,
        timelineUrgency,
        deliveryLocation,
        homeVisitRequested,
        companyOrEventName,
      }),
    [
      enquiryType,
      garmentType,
      estimatedQuantity,
      brandingNeeded,
      timelineUrgency,
      deliveryLocation,
      homeVisitRequested,
      companyOrEventName,
    ]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!firstName.trim() || !phone.trim() || !email.trim()) {
      setError("Please enter your first name, WhatsApp number, and email.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName,
          phone,
          email,
          enquiryType,
          garmentType,
          estimatedQuantity,
          brandingNeeded,
          timelineUrgency,
          deliveryLocation,
          homeVisitRequested,
          companyOrEventName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not submit enquiry.");
        setSubmitting(false);
        return;
      }
      router.push(`/thank-you?id=${encodeURIComponent(data.contact.id)}`);
    } catch {
      setError("Network error while submitting enquiry.");
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
      {/* Studio Hero */}
      <section className="grid gap-8 pb-10 lg:grid-cols-12 lg:items-end">
        <div className="lg:col-span-8">
          <span className="inline-flex items-center rounded-full border border-[#dfd5c5] bg-white px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#9a4b26]">
            In-House Bengaluru Workshop · 9 Master Tailors
          </span>
          <h1 className="mt-3 text-3xl font-bold leading-[1.12] tracking-tight text-[#181512] sm:text-5xl">
            Corporate Bulk Apparel &amp; Made-to-Measure Tailoring, Stitched to Order.
          </h1>
          <p className="mt-4 max-w-2xl text-base text-[#574f46] sm:text-lg">
            Whether you&apos;re outfitting a 50-person startup offsite or commissioning a custom blazer in Bengaluru, get an
            instant indicative range and direct follow-up from Meera and Rohit&apos;s workshop.
          </p>
        </div>
        <div className="rounded-2xl border border-[#e4dcd0] bg-white p-4 text-xs text-[#574f46] shadow-xs lg:col-span-4">
          <p className="font-bold uppercase tracking-wide text-[#181512]">Workshop Standards</p>
          <ul className="mt-2 space-y-1.5">
            <li>• Bulk Orders: 25+ pcs · 12–15 working days</li>
            <li>• Made-to-Measure: 10 days + 1 fitting</li>
            <li>• Bengaluru delivery free · Pan-India courier at cost</li>
            <li>• Automated quiet hours: zero customer messages 9 PM – 8 AM</li>
          </ul>
        </div>
      </section>

      {/* Centralized Adaptive Form + Live Indicative Estimator */}
      <section className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <div className="rounded-2xl border border-[#e4dcd0] bg-white p-6 shadow-sm sm:p-8 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#efe8dc] pb-5">
            <div>
              <h2 className="text-xl font-bold text-[#181512]">Start Your Enquiry</h2>
              <p className="text-xs text-[#6b6257]">
                Select your order type — the form adapts automatically.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => applyPreset("bulk")}
                className="rounded-lg border border-[#dfd5c5] bg-[#f8f5f0] px-2.5 py-1.5 text-xs font-semibold text-[#443d35] hover:bg-[#ece4d8]"
              >
                Demo: 60 Rush Polos
              </button>
              <button
                type="button"
                onClick={() => applyPreset("mtm")}
                className="rounded-lg border border-[#dfd5c5] bg-[#f8f5f0] px-2.5 py-1.5 text-xs font-semibold text-[#443d35] hover:bg-[#ece4d8]"
              >
                Demo: Sherwani + Home Visit
              </button>
              <button
                type="button"
                onClick={() => applyPreset("under25")}
                className="rounded-lg border border-[#dfd5c5] bg-[#f8f5f0] px-2.5 py-1.5 text-xs font-semibold text-[#443d35] hover:bg-[#ece4d8]"
              >
                Demo: 12 Printed Tees
              </button>
            </div>
          </div>

          {/* Step 1: Segmented Order Type */}
          <div className="mt-5 grid gap-2 sm:grid-cols-3">
            {(
              [
                { id: "Bulk / Corporate Order", sub: "Min. 25 pcs · Teams & Events" },
                { id: "Individual Made-to-Measure", sub: "Shirts, Trousers, Blazers, Sherwani" },
                { id: "Alterations / Fabric Only / Other", sub: "Check availability" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => switchType(opt.id)}
                className={`rounded-xl border p-3 text-left transition ${
                  enquiryType === opt.id
                    ? "border-[#9a4b26] bg-[#fbf5ee] ring-1 ring-[#9a4b26]"
                    : "border-[#e4dcd0] bg-white hover:bg-[#f8f5f0]"
                }`}
              >
                <span className="block text-sm font-bold text-[#181512]">{opt.id}</span>
                <span className="mt-0.5 block text-[11px] text-[#6b6257]">{opt.sub}</span>
              </button>
            ))}
          </div>

          {error && (
            <div className="mt-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#574f46]">
                  First Name *
                </label>
                <input
                  type="text"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="Ananya"
                  className="w-full rounded-lg border border-[#d6ccbc] px-3 py-2.5 text-sm outline-none focus:border-[#9a4b26]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#574f46]">
                  WhatsApp Number *
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98450 00000"
                  className="w-full rounded-lg border border-[#d6ccbc] px-3 py-2.5 text-sm outline-none focus:border-[#9a4b26]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#574f46]">
                  Email *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ananya@company.in"
                  className="w-full rounded-lg border border-[#d6ccbc] px-3 py-2.5 text-sm outline-none focus:border-[#9a4b26]"
                />
              </div>
            </div>

            {enquiryType !== "Alterations / Fabric Only / Other" && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#574f46]">
                    Garment Type *
                  </label>
                  <select
                    value={garmentType}
                    onChange={(e) => setGarmentType(e.target.value as GarmentType)}
                    className="w-full rounded-lg border border-[#d6ccbc] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#9a4b26]"
                  >
                    {(enquiryType === "Bulk / Corporate Order" ? BULK_GARMENTS : MTM_GARMENTS).map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#574f46]">
                    Estimated Quantity *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={estimatedQuantity}
                    onChange={(e) => setEstimatedQuantity(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#d6ccbc] px-3 py-2.5 text-sm outline-none focus:border-[#9a4b26]"
                  />
                </div>

                {enquiryType === "Bulk / Corporate Order" ? (
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#574f46]">
                      Branding / Print
                    </label>
                    <select
                      value={brandingNeeded}
                      onChange={(e) => setBrandingNeeded(e.target.value as BrandingNeeded)}
                      className="w-full rounded-lg border border-[#d6ccbc] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#9a4b26]"
                    >
                      <option value="Screen Print">Screen Print (+Rs 40/pc)</option>
                      <option value="Embroidery">Embroidery (+Rs 90/pc)</option>
                      <option value="None (Plain / Tailored)">None (Plain)</option>
                      <option value="Not sure yet">Not sure yet</option>
                    </select>
                  </div>
                ) : (
                  <div className="flex items-end pb-1">
                    <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#d6ccbc] bg-[#f8f5f0] px-3 py-2.5 text-xs font-semibold text-[#443d35] w-full">
                      <input
                        type="checkbox"
                        checked={homeVisitRequested}
                        onChange={(e) => setHomeVisitRequested(e.target.checked)}
                        className="accent-[#9a4b26]"
                      />
                      Request Home Measurement (Rs 300, waived &gt; Rs 10k)
                    </label>
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#574f46]">
                    Timeline / Urgency *
                  </label>
                  <select
                    value={timelineUrgency}
                    onChange={(e) => setTimelineUrgency(e.target.value as TimelineUrgency)}
                    className="w-full rounded-lg border border-[#d6ccbc] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#9a4b26]"
                  >
                    <option value="Standard (2+ weeks)">Standard (2+ weeks)</option>
                    <option value="Rush (7–10 days)">Rush (7–10 days · +30% if capacity)</option>
                    <option value="Flexible / Just exploring">Flexible / Just exploring</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#574f46]">
                    Delivery Location
                  </label>
                  <select
                    value={deliveryLocation}
                    onChange={(e) => setDeliveryLocation(e.target.value as DeliveryLocation)}
                    className="w-full rounded-lg border border-[#d6ccbc] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#9a4b26]"
                  >
                    <option value="Bengaluru">Bengaluru (Free delivery)</option>
                    <option value="Outside Bengaluru (India Courier)">Outside Bengaluru (Courier at cost)</option>
                  </select>
                </div>

                {enquiryType === "Bulk / Corporate Order" && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#574f46]">
                      Company / Event Name
                    </label>
                    <input
                      type="text"
                      value={companyOrEventName}
                      onChange={(e) => setCompanyOrEventName(e.target.value)}
                      placeholder="Optional"
                      className="w-full rounded-lg border border-[#d6ccbc] px-3 py-2.5 text-sm outline-none focus:border-[#9a4b26]"
                    />
                  </div>
                )}
              </div>
            )}

            <div className="pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-[#9a4b26] px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#7d3b1d] disabled:opacity-60 sm:w-auto"
              >
                {submitting ? "Submitting & Triggering Workflow..." : "Submit Enquiry →"}
              </button>
            </div>
          </form>
        </div>

        {/* Live Indicative Estimator Sidebar (Never Quotes Final Price) */}
        <aside className="rounded-2xl border border-[#e4dcd0] bg-[#181512] p-6 text-[#f8f5f0] shadow-sm lg:col-span-4">
          <p className="text-[11px] font-bold uppercase tracking-widest text-[#e6a47e]">
            Live Indicative Estimator
          </p>
          <h3 className="mt-1 text-lg font-bold">
            {liveEstimate.supported ? liveEstimate.perPieceRangeLabel : "Not Eligible for Order"}
          </h3>

          {!liveEstimate.supported ? (
            <div className="mt-4 rounded-xl border border-amber-400/30 bg-amber-950/50 p-4 text-sm text-amber-100">
              <p className="font-semibold">Heads up before you submit:</p>
              <p className="mt-1 text-xs leading-relaxed text-amber-200">{liveEstimate.reasonIfUnsupported}</p>
              <p className="mt-2 text-[11px] text-amber-300">
                You can still submit to test our polite automated WhatsApp decline workflow.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-3 text-xs text-[#d6cec3]">
              <div className="rounded-xl bg-white/5 p-3.5">
                <span className="block text-[10px] uppercase tracking-wider text-[#a99e90]">
                  Indicative Total Range
                </span>
                <span className="mt-1 block text-lg font-bold text-white">
                  {liveEstimate.indicativeTotalRangeLabel}
                </span>
              </div>
              <div>
                <span className="font-semibold text-white">Turnaround: </span>
                {liveEstimate.turnaroundLabel}
              </div>
              <div>
                <span className="font-semibold text-white">Delivery: </span>
                {liveEstimate.deliveryLabel}
              </div>
              {liveEstimate.homeVisitLabel && (
                <div className={liveEstimate.homeVisitWaived ? "text-emerald-300 font-semibold" : ""}>
                  {liveEstimate.homeVisitLabel}
                </div>
              )}
              {liveEstimate.rushNote && (
                <div className="rounded-lg border border-amber-400/40 bg-amber-950/40 p-2.5 text-amber-200">
                  {liveEstimate.rushNote}
                </div>
              )}
            </div>
          )}

          <p className="mt-5 border-t border-white/10 pt-3 text-[11px] text-[#a99e90]">
            {liveEstimate.disclaimer}
          </p>
        </aside>
      </section>

      {/* Complete Transparent Pricing & Policy Reference */}
      <section className="mt-10 grid gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-[#e4dcd0] bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#181512]">Bulk Corporate &amp; Event Pricing (25+ pcs)</h2>
            <span className="rounded-full bg-[#fbf5ee] px-3 py-1 text-[11px] font-bold text-[#9a4b26]">
              12–15 working days
            </span>
          </div>
          <table className="mt-4 w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#efe8dc] uppercase text-[#6b6257]">
                <th className="py-2">Item</th>
                <th className="py-2">25–49</th>
                <th className="py-2">50–199</th>
                <th className="py-2">200+</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f3eee5] text-[#443d35]">
              <tr><td className="py-2 font-semibold">Round-neck T-shirt</td><td>Rs 420</td><td>Rs 350</td><td>Rs 290</td></tr>
              <tr><td className="py-2 font-semibold">Polo T-shirt</td><td>Rs 590</td><td>Rs 510</td><td>Rs 440</td></tr>
              <tr><td className="py-2 font-semibold">Hoodie</td><td>Rs 1,150</td><td>Rs 980</td><td>Rs 850</td></tr>
              <tr><td className="py-2 font-semibold">Staff Shirt (Formal)</td><td>Rs 780</td><td>Rs 690</td><td>Rs 610</td></tr>
            </tbody>
          </table>
          <p className="mt-3 text-[11px] text-[#6b6257]">
            Screen print +Rs 40/pc · Embroidery +Rs 90/pc · 1 free mock-up (Rs 500/extra revision) · 50% advance on design approval.
          </p>
        </div>

        <div className="rounded-2xl border border-[#e4dcd0] bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#181512]">Individual Made-to-Measure</h2>
            <span className="rounded-full bg-[#fbf5ee] px-3 py-1 text-[11px] font-bold text-[#9a4b26]">
              10 days + 1 fitting
            </span>
          </div>
          <ul className="mt-4 divide-y divide-[#f3eee5] text-xs text-[#443d35]">
            <li className="flex justify-between py-2"><span className="font-semibold">Formal Shirt</span><span>from Rs 1,800</span></li>
            <li className="flex justify-between py-2"><span className="font-semibold">Trousers</span><span>from Rs 2,400</span></li>
            <li className="flex justify-between py-2"><span className="font-semibold">Blazer</span><span>from Rs 7,500</span></li>
            <li className="flex justify-between py-2"><span className="font-semibold">Sherwani / Occasion Wear</span><span>from Rs 12,000</span></li>
          </ul>
          <p className="mt-3 text-[11px] text-[#6b6257]">
            Home measurement: Rs 300 (waived above Rs 10,000) · No fabric-only sales, outside alterations, or single-piece printed t-shirts.
          </p>
        </div>
      </section>
    </main>
  );
}
