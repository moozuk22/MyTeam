"use client";

import { useEffect, useRef, useState } from "react";
import { SkeletonLine } from "./FinanceSkeleton";
import styles from "./ActiveDevicesModal.module.css";

type DeviceCount = { id: string; fullName: string; activeDeviceCount: number };
type Filter = "all" | "active" | "inactive";
const filters: { value: Filter; label: string }[] = [
  { value: "all", label: "Всички" },
  { value: "active", label: "С активни устройства" },
  { value: "inactive", label: "Без активни устройства" },
];

export default function ActiveDevicesModal({ clubId, onClose, isAdmin = false }: { clubId: string; onClose: () => void; isAdmin?: boolean }) {
  const [section, setSection] = useState<"players" | "coaches">("players");
  const audience = isAdmin ? section : "players";
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); closeRef.current(); }
      if (event.key !== "Tab") return;
      const buttons = dialogRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled)");
      if (!buttons?.length) return;
      const first = buttons[0], last = buttons[buttons.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialogRef.current)) {
        event.preventDefault(); first.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, []);

  return (
    <div className="amp-overlay" onClick={onClose}>
      <div ref={dialogRef} className={`amp-modal ${styles.modal}`} role="dialog" aria-modal="true" aria-labelledby="active-devices-title" tabIndex={-1} onClick={(event) => event.stopPropagation()}>
        <h2 id="active-devices-title" className={`amp-modal-title ${styles.title}`}>
          <span className="amp-modal-title-gradient">Активирани известия</span>
          <button className="amp-modal-close" type="button" onClick={onClose} aria-label="Затвори">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </h2>
        {isAdmin && (
          <div className={styles.sections} role="group" aria-label="Тип на списъка">
            <button type="button" className={`${styles.filter} ${styles.all}`} aria-pressed={audience === "players"} onClick={() => setSection("players")}>Състезатели</button>
            <button type="button" className={`${styles.filter} ${styles.all}`} aria-pressed={audience === "coaches"} onClick={() => setSection("coaches")}>Треньори</button>
          </div>
        )}
        <ActiveDevicesList key={`${clubId}:${audience}`} clubId={clubId} audience={audience} />
      </div>
    </div>
  );
}

export function ActiveDevicesList({ clubId, audience }: { clubId: string; audience: "players" | "coaches" }) {
  const isCoaches = audience === "coaches";
  const [players, setPlayers] = useState<DeviceCount[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [hasLoaded, setHasLoaded] = useState(false);
  const [accessError, setAccessError] = useState<"session" | "forbidden" | null>(null);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      setAccessError(null);
      try {
        const response = await fetch(`/api/admin/members/${isCoaches ? "coach-push-devices" : "push-devices"}?clubId=${encodeURIComponent(clubId)}`, {
          cache: "no-store",
        });
        if (!active) return;
        if (response.status === 401 || response.status === 403) {
          setPlayers([]);
          setHasLoaded(false);
          setAccessError(response.status === 401 ? "session" : "forbidden");
          return;
        }
        if (!response.ok) throw new Error("Неуспешно зареждане. Опитайте отново с „Обнови“.");
        const data: { players?: DeviceCount[]; coaches?: DeviceCount[] } = await response.json();
        if (active) {
          setPlayers((isCoaches ? data.coaches : data.players) ?? []);
          setHasLoaded(true);
        }
      } catch (error) {
        if (active) {
          setError(error instanceof Error ? error.message : "Неуспешно зареждане.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    // Ignore late responses without triggering an AbortError during effect cleanup.
    return () => { active = false; };
  }, [clubId, refresh, isCoaches]);

  const activeCount = players.filter((player) => player.activeDeviceCount > 0).length;
  const counts = { all: players.length, active: activeCount, inactive: players.length - activeCount };
  const searchQuery = search.trim().toLocaleLowerCase("bg");
  const visiblePlayers = players.filter((player) =>
    player.fullName.toLocaleLowerCase("bg").includes(searchQuery) &&
    (filter === "all" || (filter === "active" ? player.activeDeviceCount > 0 : player.activeDeviceCount === 0))
  );

  return <div className={styles.content}>
        <p className={styles.description}>{isCoaches ? "Активни устройства на треньорите в текущия клуб." : "Активни устройства на състезателите в текущия клуб."}</p>
        <div className={styles.toolbar}>
          <span role="status" aria-label={loading ? "Зареждане" : undefined} aria-busy={loading}>{loading ? <SkeletonLine wide /> : hasLoaded ? `${players.length} ${isCoaches ? "треньори" : "състезатели"}` : "Данните не са заредени"}</span>
          <button type="button" className={styles.refresh} disabled={loading || accessError !== null} onClick={() => setRefresh((value) => value + 1)}>Обнови</button>
        </div>
        <input
          type="search"
          className={styles.search}
          aria-label="Търсене по име"
          placeholder="Търсене по име…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <div className={styles.filters} role="group" aria-label="Филтър по активни устройства">
          {filters.map((item) => (
            <button key={item.value} type="button" aria-pressed={filter === item.value} className={`${styles.filter} ${styles[item.value]}`} onClick={() => setFilter(item.value)}>
              {item.label}<span>{hasLoaded ? counts[item.value] : loading ? "…" : "—"}</span>
            </button>
          ))}
        </div>
        {(error || accessError) && (
          <div className={styles.error} role="alert">
            {accessError === "session" ? <>
              <p>Сесията ви е изтекла. Влезте отново, за да заредите устройствата.</p>
              <button type="button" className={styles.refresh} onClick={() => {
                const next = window.location.pathname + window.location.search;
                window.location.assign(`/admin/login?next=${encodeURIComponent(next)}`);
              }}>Влез отново</button>
            </> : accessError === "forbidden" ? <p>Нямате права за достъп до този списък.</p>
              : <p>{error}{hasLoaded ? " Показани са последните успешно заредени данни; възможно е да не са актуални." : ""}</p>}
          </div>
        )}
        <div className={styles.list} aria-busy={loading}>
          {loading && !hasLoaded ? <div role="status" aria-label="Зареждане" aria-busy="true">{Array.from({ length: 4 }, (_, index) => <div key={index} className={styles.row} aria-hidden="true"><SkeletonLine wide /><SkeletonLine /></div>)}</div>
            : !hasLoaded ? null
            : visiblePlayers.length === 0 ? <p className={styles.empty} role="status">{players.length === 0 ? (isCoaches ? "Няма треньори в този клуб." : "Няма активни състезатели в този клуб.") : searchQuery ? (isCoaches ? "Няма треньори, отговарящи на търсенето и избрания филтър." : "Няма състезатели, отговарящи на търсенето и избрания филтър.") : (isCoaches ? "Няма треньори, отговарящи на избрания филтър." : "Няма състезатели, отговарящи на избрания филтър.")}</p>
            : <ul>{visiblePlayers.map((player) => (
              <li key={player.id} className={styles.row}>
                <span className={styles.name}>{player.fullName}</span>
                <span className={`${styles.count} ${player.activeDeviceCount > 0 ? styles.active : styles.inactive}`}>
                  <strong>{player.activeDeviceCount}</strong>
                  <span>{player.activeDeviceCount === 1 ? "активно устройство" : "активни устройства"}</span>
                </span>
              </li>
            ))}</ul>}
        </div>
  </div>;
}
