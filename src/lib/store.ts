import fs from "fs";
import path from "path";
import { computeIndicativeEstimate } from "./pricing";
import { ContactRecord, CrmStore } from "./types";
import { executeEnquiryWorkflow } from "./workflow";

const DATA_DIR = path.join(process.cwd(), "data");
const STORE_PATH = path.join(DATA_DIR, "crm-store.json");

function makeSeedContact(
  partial: Omit<ContactRecord, "indicativeEstimate" | "tags" | "stage" | "botActive" | "messages">
): ContactRecord {
  return {
    ...partial,
    indicativeEstimate: computeIndicativeEstimate(partial.customFields),
    tags: [],
    stage: "New Enquiry",
    botActive: true,
    messages: [],
  };
}

function buildSeedStore(): CrmStore {
  const now = new Date();
  const t1 = new Date(now.getTime() - 1000 * 60 * 42).toISOString();
  const t2 = new Date(now.getTime() - 1000 * 60 * 25).toISOString();
  const t3 = new Date(now.getTime() - 1000 * 60 * 10).toISOString();

  const c1 = executeEnquiryWorkflow(
    makeSeedContact({
      id: "c_arjun_indiranagar",
      firstName: "Arjun",
      phone: "+91 98450 11223",
      email: "arjun@kaverilabs.in",
      customFields: {
        enquiryType: "Bulk / Corporate Order",
        garmentType: "Polo T-shirt",
        estimatedQuantity: 85,
        brandingNeeded: "Embroidery",
        timelineUrgency: "Rush (7–10 days)",
        deliveryLocation: "Bengaluru",
        homeVisitRequested: false,
        companyOrEventName: "Kaveri Labs Offsite",
      },
      createdAt: t1,
      updatedAt: t1,
    }),
    11,
    new Date(t1)
  );

  const c2 = executeEnquiryWorkflow(
    makeSeedContact({
      id: "c_priya_sherwani",
      firstName: "Priya",
      phone: "+91 99001 44556",
      email: "priya.nair@gmail.com",
      customFields: {
        enquiryType: "Individual Made-to-Measure",
        garmentType: "Sherwani / Occasion Wear",
        estimatedQuantity: 1,
        brandingNeeded: "None (Plain / Tailored)",
        timelineUrgency: "Standard (2+ weeks)",
        deliveryLocation: "Bengaluru",
        homeVisitRequested: true,
        companyOrEventName: "",
      },
      createdAt: t2,
      updatedAt: t2,
    }),
    11,
    new Date(t2)
  );

  const c3 = executeEnquiryWorkflow(
    makeSeedContact({
      id: "c_rohan_small",
      firstName: "Rohan",
      phone: "+91 97312 88990",
      email: "rohan.k@yahoo.com",
      customFields: {
        enquiryType: "Bulk / Corporate Order",
        garmentType: "Round-neck T-shirt",
        estimatedQuantity: 8,
        brandingNeeded: "Screen Print",
        timelineUrgency: "Standard (2+ weeks)",
        deliveryLocation: "Bengaluru",
        homeVisitRequested: false,
        companyOrEventName: "College Club",
      },
      createdAt: t3,
      updatedAt: t3,
    }),
    11,
    new Date(t3)
  );

  return {
    simulatedIstHour: null,
    contacts: [c1.updatedContact, c2.updatedContact, c3.updatedContact],
    outbox: [...c3.outboxItems, ...c2.outboxItems, ...c1.outboxItems],
    workflowLogs: [c3.log, c2.log, c1.log],
  };
}

export function readStore(): CrmStore {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(STORE_PATH)) {
    const seed = buildSeedStore();
    fs.writeFileSync(STORE_PATH, JSON.stringify(seed, null, 2), "utf8");
    return seed;
  }
  return JSON.parse(fs.readFileSync(STORE_PATH, "utf8")) as CrmStore;
}

export function writeStore(store: CrmStore): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), "utf8");
}

export function resetStore(): CrmStore {
  const seed = buildSeedStore();
  writeStore(seed);
  return seed;
}
