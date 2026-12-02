"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Bell, RefreshCw, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import BugReportDetailDialog from "@/app/admin/bug-reports/BugReportDetailDialog";
import type { BugReportListResponse, BugReportRow } from "@/app/admin/bug-reports/types";
import { SkeletonLine } from "@/app/admin/members/_components/FinanceSkeleton";
import { bugReportPreview, bugReportSender } from "./bugReportPreview";
import { loadBugReports } from "./loadBugReports";
import styles from "./BugReportBell.module.css";

/** The reports page supplies a refresh key and shares its existing SSE connection. */
export default function BugReportBell({ refreshKey, live = true }: { refreshKey?: unknown; live?: boolean }) {
  const [data, setData] = useState<BugReportListResponse | null>(null);
  const [shown, setShown] = useState<BugReportListResponse | null>(null);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<BugReportRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const controller = new AbortController();
    loadBugReports(controller.signal)
      .then((body) => {
        if (!controller.signal.aborted) { setData(body); setError(null); }
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(failure instanceof TypeError ? "Няма връзка със сървъра. Проверете интернет връзката си и опитайте отново." : failure instanceof Error ? failure.message : "Сигналите не могат да бъдат заредени.");
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [revision, refreshKey]);

  useEffect(() => {
    if (!live) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let reconnecting = false;
    const refresh = () => { clearTimeout(timer); timer = setTimeout(() => setRevision((value) => value + 1), 300); };
    const source = new EventSource("/api/admin/bug-reports/events", { withCredentials: true });
    source.onmessage = (event) => {
      try { if (JSON.parse(event.data)?.type === "bug-report-changed") refresh(); } catch { /* Ignore malformed events. */ }
    };
    source.onerror = () => { reconnecting = true; };
    source.onopen = () => { if (reconnecting) refresh(); reconnecting = false; };
    return () => { source.close(); clearTimeout(timer); };
  }, [live]);

  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
    if (!open && dialog.current?.open) dialog.current.close();
  }, [open]);

  const items = shown ?? data;
  const changed = shown && data && JSON.stringify(shown) !== JSON.stringify(data);
  const count = data?.statusCounts.new;
  return <>
    <button type="button" className={styles.bell} aria-label={`Сигнали${count === undefined ? "" : `: ${count} нови`}`} aria-haspopup="dialog" onClick={() => { setShown(data); setOpen(true); setRevision((value) => value + 1); }}>
      <Bell size={21} aria-hidden="true" />
      {count !== undefined && count > 0 && <span className={styles.badge}>{count > 99 ? "99+" : count}</span>}
    </button>
    <dialog ref={dialog} className={styles.dialog} aria-labelledby={titleId} onCancel={() => setOpen(false)} onClick={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <header className={styles.header}><div><h2 id={titleId}>Сигнали</h2><p className={styles.hint}>{count === undefined ? "Проблеми и предложения" : `Последни сигнали · ${count} нови`}</p></div><button type="button" className={styles.close} aria-label="Затвори" onClick={() => setOpen(false)}><X size={20} /></button></header>
      <div className={styles.body} tabIndex={0} role="region" aria-label="Последни сигнали">
      {error && <div role="alert" className={styles.error}><TriangleAlert size={24} aria-hidden="true" /><strong>Неуспешно зареждане</strong><p>{error}</p><button className={styles.retry} disabled={loading} onClick={() => { setError(null); setLoading(true); setRevision((value) => value + 1); }}><RefreshCw size={16} aria-hidden="true" />Опитай отново</button></div>}
      {changed && <button className={styles.action} onClick={() => setShown(data)}>Има промени. Обнови списъка</button>}
      {!items && !error && <div role="status" aria-label="Зареждане" aria-busy="true">{[0, 1, 2].map((key) => <div key={key} className={styles.skeleton}><SkeletonLine /><SkeletonLine wide /><SkeletonLine wide /></div>)}</div>}
      {items?.items.length === 0 && <p>Няма сигнали.</p>}
      {items && <ul className={styles.list}>{items.items.map((report) => <li key={report.id}>
        <button className={styles.item} onClick={() => { setOpen(false); setSelected(report); }}>
          <strong>{bugReportSender(report)}</strong><span>{report.clubName ?? "Без клуб"}</span>
          <span className={styles.description}>{bugReportPreview(report.description)}</span>
        </button>
      </li>)}</ul>}
      </div>
      <footer className={styles.footer}><Link href="/admin/bug-reports" className={styles.action} onClick={() => setOpen(false)}>Всички сигнали{items ? ` (${items.total})` : ""}</Link></footer>
    </dialog>
    <BugReportDetailDialog report={selected} onClose={() => setSelected(null)} onSaved={(report) => { setSelected(report); setRevision((value) => value + 1); }} />
  </>;
}
