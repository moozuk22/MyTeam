"use client";
import { useState } from "react";
import type { MemberMatchDetails } from "@/components/MemberMatchDetailsModal";
export default function CompetitionRegistrationControl({ match, cardCode, onSaved }: { match: MemberMatchDetails; cardCode: string; onSaved: () => void | Promise<void> }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function change() {
    setSaving(true); setError("");
    try {
      const response = await fetch(`/api/members/${encodeURIComponent(cardCode)}/matches/${match.id}/register`, { method: match.isRegistered ? "DELETE" : "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Грешка при записване.");
      await onSaved();
    } catch (error) { setError(error instanceof Error ? error.message : "Грешка при записване."); }
    finally { setSaving(false); }
  }
  return <section className="match-attendance-control match-attendance-control--member" aria-label="Записване за състезание">
    <p className={match.isConfirmed ? "match-attendance-present" : undefined}>{match.isRegistered ? (match.isConfirmed ? "Записани сте за състезанието." : `В чакащия списък сте: №${match.waitlistPosition}.`) : `Свободни места: ${match.spotsRemaining ?? 0} от ${match.maxSpots}.`}</p>
    <button type="button" className={`pm-btn ${match.isRegistered ? "training-optout-btn" : "training-attend-btn"}`} disabled={saving} onClick={() => void change()}>{saving ? "Запазване…" : match.isRegistered ? "Откажи записването" : (match.spotsRemaining ?? 0) > 0 ? "Запиши се" : "Включи се в чакащия списък"}</button>
    {error && <p role="alert">{error}</p>}
  </section>;
}
