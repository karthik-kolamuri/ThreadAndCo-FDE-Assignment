export type EnquiryType =
  | "Bulk / Corporate Order"
  | "Individual Made-to-Measure"
  | "Alterations / Fabric Only / Other";

export type GarmentType =
  | "Round-neck T-shirt"
  | "Polo T-shirt"
  | "Hoodie"
  | "Staff Shirt (Formal)"
  | "Formal Shirt"
  | "Trousers"
  | "Blazer"
  | "Sherwani / Occasion Wear"
  | "Not listed";

export type BrandingNeeded =
  | "None (Plain / Tailored)"
  | "Screen Print"
  | "Embroidery"
  | "Not sure yet";

export type TimelineUrgency =
  | "Standard (2+ weeks)"
  | "Rush (7–10 days)"
  | "Flexible / Just exploring";

export type DeliveryLocation = "Bengaluru" | "Outside Bengaluru (India Courier)";

export type PipelineStage =
  | "New Enquiry"
  | "Priority — Bulk / Rush"
  | "Qualifying (Bot / WhatsApp)"
  | "Human Review / Quoting"
  | "Won (50% Advance / Confirmed)"
  | "Not a Fit / Closed";

export type WorkflowBranch =
  | "Bulk / Corporate Order (25+ pcs)"
  | "Individual Made-to-Measure"
  | "Disqualified (Cannot Serve)";

export interface CustomFields {
  enquiryType: EnquiryType;
  garmentType: GarmentType;
  estimatedQuantity: number;
  brandingNeeded: BrandingNeeded;
  timelineUrgency: TimelineUrgency;
  deliveryLocation: DeliveryLocation;
  homeVisitRequested: boolean;
  companyOrEventName?: string;
}

export interface IndicativeEstimate {
  supported: boolean;
  reasonIfUnsupported?: string;
  perPieceRangeLabel: string;
  indicativeTotalRangeLabel: string;
  turnaroundLabel: string;
  deliveryLabel: string;
  homeVisitLabel?: string;
  homeVisitWaived?: boolean;
  rushNote?: string;
  disclaimer: string;
}

export interface ChatMessage {
  id: string;
  sender: "customer" | "bot" | "human";
  senderName: string;
  text: string;
  timestamp: string;
}

export interface OutboxMessage {
  id: string;
  contactId: string;
  contactName: string;
  channel: "whatsapp" | "email" | "internal_alert";
  recipient: string;
  subject?: string;
  body: string;
  status: "sent" | "queued_quiet_hours";
  scheduledForLabel?: string;
  createdAt: string;
  workflowStep: string;
}

export interface WorkflowExecutionLog {
  id: string;
  contactId: string;
  workflowName: string;
  branch: WorkflowBranch;
  stepsExecuted: string[];
  quietHoursApplied: boolean;
  clockUsedLabel: string;
  executedAt: string;
}

export interface ContactRecord {
  id: string;
  firstName: string;
  phone: string;
  email: string;
  customFields: CustomFields;
  indicativeEstimate: IndicativeEstimate;
  tags: string[];
  stage: PipelineStage;
  botActive: boolean;
  handoverReason?: string;
  firmQuoteSent?: string;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface CrmStore {
  simulatedIstHour: number | null;
  contacts: ContactRecord[];
  outbox: OutboxMessage[];
  workflowLogs: WorkflowExecutionLog[];
}
