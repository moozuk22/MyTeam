"use client";

import { useEffect, useId, useRef, useState } from "react";
import { MATCH_ABSENCE_REASONS, type MatchAttendance } from "@/lib/matchAttendanceRules";
import "@/components/matchAttendance.css";
import FinanceSkeleton from "@/app/admin/members/_components/FinanceSkeleton";

type Roster = { enabled: boolean; maxSpots?: number | null; players: (MatchAttendance & { id: string; registrationPosition?: number; fullName: string; teamGroup: number | null })[] };
export default function MatchAttendancePanel({ clubId, matchId }: { clubId: string; matchId: string }) {
  const [roster, setRoster] = useState<Roster | null>(null);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState(true);
  const [savingPlayerId, setSavingPlayerId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState("");
  const [registrationFilter, setRegistrationFilter] = useState<"registered" | "waiting" | "all">("registered");
  const playersBodyId = useId();
  const requestRef = useRef<AbortController | null>(null);
  const endpoint = "/api/admin/clubs/" + encodeURIComponent(clubId) + "/matches/" + encodeURIComponent(matchId) + "/attendance";
  async function refresh() {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    const response = await fetch(endpoint, { cache: "no-store", signal: controller.signal });
    if (!response.ok) throw new Error("Неуспешно зареждане на присъствието.");
    const data = await response.json();
    if (controller.signal.aborted) return;
    setRoster(data);
    setError("");
  }
  async function toggleAttendance(player: Roster["players"][number]) {
    setSavingPlayerId(player.id);
    setSaveError("");
    try {
      const response = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerId: player.id, present: !player.present, reasonCode: "other", reasonText: "Промяна направена от треньор" }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Грешка при запазване.");
      await refresh();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Грешка при запазване.");
    } finally { setSavingPlayerId(null); }
  }
  useEffect(() => {
    let active = true;
    let generation = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let reconnect = false;
    async function load() {
      const current = ++generation;
      requestRef.current?.abort();
      const controller = new AbortController();
      requestRef.current = controller;
      try {
        const response = await fetch(endpoint, { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("Неуспешно зареждане на присъствието.");
        const data = await response.json() as Roster;
        if (active && !controller.signal.aborted && current === generation) { setRoster(data); setError(""); }
      } catch (error) { if (active && !controller.signal.aborted) setError(error instanceof Error ? error.message : "Грешка при зареждане."); }
    }
    void load();
    const stream = new EventSource("/api/admin/clubs/" + encodeURIComponent(clubId) + "/training-attendance/stream");
    const scheduleLoad = () => { clearTimeout(timer); timer = setTimeout(() => void load(), 300); };
    stream.addEventListener("attendance-update", scheduleLoad);
    stream.onerror = () => { reconnect = true; };
    stream.onopen = () => { if (reconnect) { reconnect = false; scheduleLoad(); } };
    window.addEventListener("focus", load);
    return () => { active = false; clearTimeout(timer); requestRef.current?.abort(); stream.close(); window.removeEventListener("focus", load); };
  }, [endpoint, clubId]);
  if (error) return <p role="alert">{error}</p>;
  if (!roster) return <FinanceSkeleton />;
  if (!roster.enabled) return null;
  const maxSpots = roster.maxSpots;
  const registered = maxSpots == null ? [] : roster.players.filter((p) => p.registrationPosition && p.registrationPosition <= maxSpots);
  const waiting = maxSpots == null ? [] : roster.players.filter((p) => (p.registrationPosition ?? 0) > maxSpots);
  const visiblePlayers = maxSpots == null || registrationFilter === "all" ? roster.players
    : [...(registrationFilter === "registered" ? registered : waiting)].sort((a, b) => (a.registrationPosition ?? 0) - (b.registrationPosition ?? 0));
  return <section className="match-attendance-panel" aria-label="Присъствие за мача">
    <div className="amp-training-table-wrap">
      <button type="button" className="amp-training-players-toggle" aria-expanded={expanded} aria-controls={playersBodyId} onClick={() => setExpanded((current) => !current)}>
        <span>{maxSpots == null ? `Състезатели (${roster.players.length})` : `Записани (${registered.length}/${maxSpots}) · Чакащи (${waiting.length})`}</span>
        <span className={`amp-training-players-toggle-arrow${expanded ? " amp-training-players-toggle-arrow--open" : ""}`} aria-hidden="true">▾</span>
      </button>
      <div id={playersBodyId} className={`amp-training-players-body${expanded ? " amp-training-players-body--open" : ""}`} inert={!expanded}>
        <div>
        {maxSpots != null && <div className="match-registration-filters" role="group" aria-label="Филтър за записване">
          {([
            ["registered", `Записани (${registered.length})`],
            ["waiting", `Чакащи (${waiting.length})`],
            ["all", `Всички (${roster.players.length})`],
          ] as const).map(([value, label]) => <button key={value} type="button" className={`amp-btn amp-btn--compact ${registrationFilter === value ? "amp-btn--primary" : "amp-btn--ghost"}`} aria-pressed={registrationFilter === value} onClick={() => setRegistrationFilter(value)}>{label}</button>)}
        </div>}
        {visiblePlayers.length === 0 ? <p className="amp-empty amp-empty--modal">{maxSpots != null && registrationFilter !== "all" ? registrationFilter === "registered" ? "Все още няма записани състезатели." : "Няма състезатели в опашката." : "Няма състезатели за този отбор."}</p> : <table className="amp-training-table">
          <thead><tr><th scope="col">Име</th><th scope="col">Набор</th><th scope="col">Статус</th></tr></thead>
          <tbody>{visiblePlayers.map((player) => {
            const reasonLabel = MATCH_ABSENCE_REASONS[player.reasonCode as keyof typeof MATCH_ABSENCE_REASONS];
            return <tr key={player.id}>
              <td>{player.fullName}</td>
              <td>{player.teamGroup ?? "-"}</td>
              <td>
                {roster.maxSpots != null ? <span className={`amp-training-tag ${player.registrationPosition && player.registrationPosition <= roster.maxSpots ? "amp-training-tag--in" : "amp-training-tag--out"}`}>{!player.registrationPosition ? "Не е записан" : player.registrationPosition <= roster.maxSpots ? "Записан" : `Чакащ №${player.registrationPosition - roster.maxSpots}`}</span> : <button type="button" className={`amp-training-tag ${player.present ? "amp-training-tag--in" : "amp-training-tag--out"}`} disabled={savingPlayerId !== null} onClick={() => void toggleAttendance(player)} title={player.present ? "Отбележи отсъствие" : "Отбележи присъствие"} aria-label={`${player.fullName}: ${player.present ? "Ще присъства. Отбележи отсъствие" : "Няма да присъства. Отбележи присъствие"}`}>
                  {savingPlayerId === player.id ? "Запазване..." : player.present ? "Ще присъства" : "Няма да присъства"}
                </button>}
                {roster.maxSpots == null && !player.present && <small className="match-attendance-table-reason">Причина: {player.reasonText || reasonLabel || "—"}</small>}
              </td>
            </tr>;
          })}</tbody>
        </table>}
        </div>
      </div>
    </div>
    {saveError && <p role="alert" className="match-attendance-error">{saveError}</p>}
  </section>;
}
