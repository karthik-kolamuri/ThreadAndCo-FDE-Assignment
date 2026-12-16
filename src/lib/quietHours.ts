export interface QuietHoursResult {
  isQuiet: boolean;
  istHour: number;
  istMinute: number;
  clockLabel: string;
  scheduledLabel?: string;
}

/**
 * Rule #4: Never message customers after 9:00 PM or before 8:00 AM IST.
 */
export function evaluateQuietHours(simulatedIstHour: number | null, now: Date = new Date()): QuietHoursResult {
  if (simulatedIstHour !== null && Number.isInteger(simulatedIstHour) && simulatedIstHour >= 0 && simulatedIstHour <= 23) {
    const isQuiet = simulatedIstHour < 8 || simulatedIstHour >= 21;
    const hh = String(simulatedIstHour).padStart(2, "0");
    return {
      isQuiet,
      istHour: simulatedIstHour,
      istMinute: 0,
      clockLabel: `${hh}:00 IST (Simulated)`,
      scheduledLabel: isQuiet ? "Queued for 08:00 AM IST" : undefined,
    };
  }

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "12");
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  const isQuiet = hour < 8 || hour >= 21;
  const hh = String(hour).padStart(2, "0");
  const mm = String(minute).padStart(2, "0");

  return {
    isQuiet,
    istHour: hour,
    istMinute: minute,
    clockLabel: `${hh}:${mm} IST (Live)`,
    scheduledLabel: isQuiet ? "Queued for 08:00 AM IST" : undefined,
  };
}
