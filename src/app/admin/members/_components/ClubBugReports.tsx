"use client";

import { useCallback, useEffect, useId, useRef, useState, type RefObject } from "react";
import { CheckCircle2, ChevronLeft, ChevronRight, ImageIcon, Inbox } from "lucide-react";
import { applyCloudinaryTransformToUrl } from "@/lib/cloudinaryImagePath";
import { BUG_REPORT_KIND_LABELS, BUG_REPORT_TOPIC_LABELS } from "@/lib/bugReportOptions";
import { formatBugReportDate, lastBugReportPage } from "@/app/admin/bug-reports/bugReportFormat";
import type { ClubBugReportListResponse, ClubBugReportRow } from "@/app/admin/bug-reports/types";
import { useClubBugReportCount, type ClubBugReportCounts } from "../_hooks/useClubBugReportCount";
import { useClubBugReportEvents } from "../_hooks/useClubBugReportEvents";
import { SkeletonLine } from "./FinanceSkeleton";
import { XIcon } from "./members-page-icons";
import styles from "./ClubBugReports.module.css";

type View = "active" | "resolved";

/** The open dialog handles a live change. It returns true when it loaded the counts too. */
type LiveHandler = (change: { reportIds: string[]; missed: boolean }) => boolean;

function reportsUrl(clubId: string, coachGroupId: string, view: View, page: number) {
  const params = new URLSearchParams({ view, page: String(page) });
  if (coachGroupId) params.set("coachGroupId", coachGroupId);
  return `/api/admin/clubs/${encodeURIComponent(clubId)}/bug-reports?${params}`;
}

function reporterText(report: ClubBugReportRow) {
  if (report.reporterType === "player") return report.playerName ? `Състезател: ${report.playerName}` : "Състезател";
  return report.reporterType === "coach" ? "Треньор" : "Админ";
}

/**
 * The "Сигнали от екипа" button and its dialog. The parent gives it a `key` with the club and
 * the group, so the counts and the list start again when the page changes scope.
 */
export function ClubBugReportsButton({ clubId, coachGroupId }: { clubId: string; coachGroupId: string }) {
  const [open, setOpen] = useState(false);
  const { counts, setCounts, refresh } = useClubBugReportCount(clubId, coachGroupId, true);
  const active = counts?.active ?? 0;
  const liveRef = useRef<LiveHandler | null>(null);
  // Live changes from the team or from other coaches. The count updates at once.
  useClubBugReportEvents(clubId, coachGroupId, true, (change) => {
    if (!liveRef.current?.(change)) void refresh();
  });

  return (
    <>
      <button
        type="button"
        className={`amp-btn--compact amp-report-btn ${styles.trigger}`}
        onClick={() => setOpen(true)}
        aria-label={active > 0 ? `Сигнали от екипа, ${active} активни` : "Сигнали от екипа"}
      >
        <Inbox size={16} aria-hidden="true" />
        <span>Сигнали от екипа</span>
        {active > 0 && (
          <span className={styles.count} aria-hidden="true">
            {active > 99 ? "99+" : active}
          </span>
        )}
      </button>
      {open && (
        <ClubBugReportsDialog
          clubId={clubId}
          coachGroupId={coachGroupId}
          counts={counts}
          onCounts={setCounts}
          liveRef={liveRef}
          onClose={() => {
            setOpen(false);
            void refresh();
          }}
        />
      )}
    </>
  );
}

function ClubBugReportsDialog({
  clubId,
  coachGroupId,
  counts,
  onCounts,
  liveRef,
  onClose,
}: {
  clubId: string;
  coachGroupId: string;
  counts: ClubBugReportCounts | null;
  onCounts: (counts: ClubBugReportCounts) => void;
  liveRef: RefObject<LiveHandler | null>;
  onClose: () => void;
}) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const [view, setView] = useState<View>("active");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [items, setItems] = useState<ClubBugReportRow[] | null>(null);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<{ id: string; message: string } | null>(null);
  const [doneMessage, setDoneMessage] = useState("");
  // Changes from other people that the list does not show yet.
  const [liveNotice, setLiveNotice] = useState(false);
  // Reports that this dialog marked as done. Their live events are not news for this user.
  const ownChangesRef = useRef(new Set<string>());

  // Each load aborts the one before it, so an old answer never replaces the page that the user opened.
  const load = useCallback(async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const { signal } = controller;
    try {
      const response = await fetch(reportsUrl(clubId, coachGroupId, view, page), { cache: "no-store", signal });
      const body = (await response.json().catch(() => null)) as (ClubBugReportListResponse & { error?: string }) | null;
      if (signal.aborted) return;
      if (!response.ok || !body?.items) throw new Error(body?.error || "Сигналите не бяха заредени.");
      onCounts(body.counts);
      const lastPage = lastBugReportPage(view === "active" ? body.counts.active : body.counts.resolved, body.pageSize);
      if (body.items.length === 0 && page > lastPage) {
        // The page became empty, for example after the last report on it was marked as done.
        setItems(null);
        setPage(lastPage);
        return;
      }
      setItems(body.items);
      setPageSize(body.pageSize);
      setLiveNotice(false);
    } catch (err) {
      if (signal.aborted) return;
      setError(err instanceof Error ? err.message : "Сигналите не бяха заредени.");
    }
  }, [clubId, coachGroupId, view, page, onCounts]);

  useEffect(() => {
    void load();
    return () => controllerRef.current?.abort();
  }, [load, reloadKey]);

  // Live changes: the counts update at once. The list does not change under the user:
  // a notice asks first. An empty list, an error, or a load in progress loads at once.
  const listStateRef = useRef({ items, error });
  useEffect(() => {
    listStateRef.current = { items, error };
  }, [items, error]);
  useEffect(() => {
    liveRef.current = ({ reportIds, missed }) => {
      const news = missed || reportIds.some((id) => !ownChangesRef.current.has(id));
      if (!news) return false;
      const { items: shown, error: failed } = listStateRef.current;
      if (!shown || shown.length === 0 || failed) {
        setError("");
        void load();
        return true;
      }
      setLiveNotice(true);
      return false;
    };
    return () => {
      liveRef.current = null;
    };
  }, [liveRef, load]);

  const showLiveChanges = () => {
    setLiveNotice(false);
    setConfirmingId(null);
    setActionError(null);
    setDoneMessage("");
    void load();
  };

  // The parent gives a new onClose on each render. A ref keeps the effect below to one run.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKey);
      opener?.focus();
    };
  }, []);

  const switchView = (next: View) => {
    if (next === view) return;
    setView(next);
    setPage(1);
    setItems(null);
    setError("");
    setConfirmingId(null);
    setActionError(null);
    setDoneMessage("");
  };

  const goToPage = (next: number) => {
    setPage(next);
    setItems(null);
    setError("");
    setConfirmingId(null);
    setActionError(null);
    setDoneMessage("");
    // Show the top of the new page.
    const body = dialogRef.current?.querySelector(".amp-modal-body");
    if (body) body.scrollTop = 0;
    if (dialogRef.current) dialogRef.current.scrollTop = 0;
  };

  const retry = () => {
    setItems(null);
    setError("");
    setReloadKey((key) => key + 1);
  };

  const markDone = async (report: ClubBugReportRow) => {
    if (savingId) return;
    setSavingId(report.id);
    setActionError(null);
    setDoneMessage("");
    ownChangesRef.current.add(report.id);
    try {
      const response = await fetch(`/api/admin/clubs/${encodeURIComponent(clubId)}/bug-reports/${report.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ done: true, coachGroupId: coachGroupId || null }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || "Промените не бяха запазени. Опитайте отново.");
      setItems((current) => current?.filter((item) => item.id !== report.id) ?? current);
      if (counts) onCounts({ active: Math.max(0, counts.active - 1), resolved: counts.resolved + 1 });
      setConfirmingId(null);
      setDoneMessage("Сигналът е отбелязан като решен. Ще го намерите в „Решени“.");
      // Get the page again, so the next report moves up into it. The list stays visible meanwhile.
      void load();
    } catch (err) {
      setActionError({ id: report.id, message: err instanceof Error ? err.message : "Промените не бяха запазени. Опитайте отново." });
    } finally {
      setSavingId(null);
    }
  };

  const loading = items === null && !error;
  const totalPages = counts ? lastBugReportPage(view === "active" ? counts.active : counts.resolved, pageSize) : 1;

  return (
    <div className="amp-overlay amp-overlay--member-notifications" onClick={onClose}>
      <div
        ref={dialogRef}
        className="amp-modal amp-modal--member-notifications"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="amp-modal-tint" aria-hidden="true" />
        <h2 className="amp-modal-title" id={titleId}>
          <span className="amp-modal-title-gradient">Сигнали от екипа</span>
          <button ref={closeRef} type="button" className="amp-modal-close" onClick={onClose} aria-label="Затвори">
            <XIcon />
          </button>
        </h2>
        <div className="amp-modal-body">
          <p className={styles.intro}>
            Екипът на MyTeam прегледа тези сигнали. Клубът може да ги оправи сам, например плащане или данни на състезател.
          </p>

          <div className={styles.tabs} role="tablist" aria-label="Сигнали">
            {(["active", "resolved"] as const).map((option) => (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={view === option}
                className={`${styles.tab} ${view === option ? styles.tabActive : ""}`}
                onClick={() => switchView(option)}
              >
                {option === "active" ? "Активни" : "Решени"}
                {counts && <span className={styles.tabCount}>{option === "active" ? counts.active : counts.resolved}</span>}
              </button>
            ))}
          </div>

          {liveNotice && (
            <div className={styles.liveNotice} role="status">
              <span>Има промени в сигналите.</span>
              <button type="button" className={`amp-btn amp-btn--ghost ${styles.actionButton}`} onClick={showLiveChanges}>
                Обнови
              </button>
            </div>
          )}

          {doneMessage && (
            <p className={styles.success} role="status">
              {doneMessage}
            </p>
          )}

          {loading ? (
            <div className={styles.list} role="status" aria-label="Зареждане" aria-busy="true">
              {[0, 1, 2].map((index) => (
                <div key={index} className={`amp-member-notification-item ${styles.skeletonItem}`} aria-hidden="true">
                  <SkeletonLine />
                  <SkeletonLine wide />
                  <SkeletonLine wide />
                  <SkeletonLine />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className={styles.error} role="alert">
              <p>{error}</p>
              <button type="button" className={`amp-btn amp-btn--ghost ${styles.actionButton}`} onClick={retry}>
                Опитай отново
              </button>
            </div>
          ) : items && items.length === 0 ? (
            <p className="amp-empty amp-empty--modal">
              {view === "active" ? "Няма активни сигнали. Всичко е наред." : "Още няма решени сигнали."}
            </p>
          ) : (
            <ul className={styles.list}>
              {items?.map((report) => (
                <li key={report.id} className={`amp-member-notification-item ${styles.item}`}>
                  <div className="amp-member-notification-head">
                    <h3>
                      {BUG_REPORT_KIND_LABELS[report.kind]}
                      {report.topic ? ` · ${BUG_REPORT_TOPIC_LABELS[report.topic]}` : ""}
                    </h3>
                  </div>
                  <p className={styles.description}>{report.description}</p>

                  {report.images.length > 0 && (
                    <div className={styles.images}>
                      {report.images.map((image, index) => (
                        <a
                          key={image.id}
                          href={image.imageUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={styles.imageLink}
                          aria-label={`Отвори снимка ${index + 1} в нов раздел`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={applyCloudinaryTransformToUrl(image.imageUrl, "c_fill,w_160,h_160,q_auto,f_auto")}
                            alt={`Снимка ${index + 1}`}
                            loading="lazy"
                          />
                        </a>
                      ))}
                    </div>
                  )}

                  {report.clubMessage && (
                    <div className={styles.message}>
                      <span className={styles.messageLabel}>Съобщение от екипа</span>
                      <p>{report.clubMessage}</p>
                    </div>
                  )}

                  <div className="amp-member-notification-meta">
                    <span>{reporterText(report)}</span>
                    {report.coachGroupName && <span>{report.coachGroupName}</span>}
                    {report.images.length > 0 && (
                      <span className={styles.imageCount}>
                        <ImageIcon size={12} aria-hidden="true" />
                        {report.images.length}
                        <span className={styles.srOnly}> снимки</span>
                      </span>
                    )}
                  </div>
                  <time dateTime={report.createdAt}>Изпратен на {formatBugReportDate(report.createdAt)}</time>
                  {view === "resolved" && report.clubResolvedAt && (
                    <p className={styles.resolved}>
                      <CheckCircle2 size={14} aria-hidden="true" />
                      Решен на {formatBugReportDate(report.clubResolvedAt)}
                    </p>
                  )}

                  {view === "active" &&
                    (confirmingId === report.id ? (
                      <div className={styles.confirm}>
                        <p>Отбелязвате сигнала като решен. Екипът ще го види.</p>
                        <div className={styles.actions}>
                          <button
                            type="button"
                            className={`amp-btn amp-btn--ghost ${styles.actionButton}`}
                            disabled={savingId === report.id}
                            onClick={() => setConfirmingId(null)}
                          >
                            Отказ
                          </button>
                          <button
                            type="button"
                            className={`amp-btn amp-btn--primary ${styles.actionButton}`}
                            disabled={savingId === report.id}
                            onClick={() => void markDone(report)}
                          >
                            {savingId === report.id ? "Записване…" : "Потвърди"}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className={styles.actions}>
                        <button
                          type="button"
                          className={`amp-btn amp-btn--primary ${styles.actionButton}`}
                          disabled={savingId !== null}
                          onClick={() => {
                            setConfirmingId(report.id);
                            setActionError(null);
                          }}
                        >
                          <CheckCircle2 size={16} aria-hidden="true" />
                          Готово
                        </button>
                      </div>
                    ))}
                  {actionError?.id === report.id && (
                    <p className={styles.actionError} role="alert">
                      {actionError.message}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}

          {!loading && !error && totalPages > 1 && (
            <nav className={styles.pagination} aria-label="Страници">
              <button
                type="button"
                className={`amp-btn amp-btn--ghost ${styles.actionButton}`}
                disabled={page <= 1}
                onClick={() => goToPage(page - 1)}
              >
                <ChevronLeft size={16} aria-hidden="true" />
                Предишна
              </button>
              <span className={styles.pageInfo}>
                {page} / {totalPages}
              </span>
              <button
                type="button"
                className={`amp-btn amp-btn--ghost ${styles.actionButton}`}
                disabled={page >= totalPages}
                onClick={() => goToPage(page + 1)}
              >
                Следваща
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </nav>
          )}
        </div>
      </div>
    </div>
  );
}
