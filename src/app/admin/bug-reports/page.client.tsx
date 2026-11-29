"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, ImageIcon, X } from "lucide-react";
import {
  BUG_REPORT_KIND_LABELS,
  BUG_REPORT_REPORTER_LABELS,
  BUG_REPORT_STATUS_LABELS,
  BUG_REPORT_STATUSES,
  BUG_REPORT_TOPIC_LABELS,
} from "@/lib/bugReportOptions";
import BugReportDetailDialog from "./BugReportDetailDialog";
import { formatBugReportDate } from "./bugReportFormat";
import type { BugReportKind, BugReportListResponse, BugReportRow, BugReportStatus } from "./types";
import styles from "./BugReports.module.css";

type Filters = {
  status: BugReportStatus | null;
  kind: BugReportKind | null;
  club: { id: string; name: string } | null;
  page: number;
};

const KIND_FILTERS: Array<{ value: BugReportKind | null; label: string }> = [
  { value: null, label: "Всички видове" },
  { value: "problem", label: "Проблеми" },
  { value: "suggestion", label: "Предложения" },
];

function reporterText(report: BugReportRow) {
  const who = BUG_REPORT_REPORTER_LABELS[report.reporterType];
  return report.reporterType === "player" && report.playerName ? `${who}: ${report.playerName}` : who;
}

export function BugReportListSkeleton() {
  return (
    <div className={styles.list} role="status" aria-label="Зареждане" aria-busy="true">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className={`${styles.card} ${styles.cardSkeleton}`} aria-hidden="true">
          <div className={styles.badges}>
            <span className={`${styles.skeletonLine} ${styles.skeletonChip}`} />
            <span className={`${styles.skeletonLine} ${styles.skeletonChip}`} />
          </div>
          <span className={`${styles.skeletonLine} ${styles.skeletonWide}`} />
          <span className={styles.skeletonLine} />
          <span className={`${styles.skeletonLine} ${styles.skeletonShort}`} />
        </div>
      ))}
    </div>
  );
}

export default function BugReportsClient() {
  const [filters, setFilters] = useState<Filters>({ status: "new", kind: null, club: null, page: 1 });
  const [data, setData] = useState<BugReportListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selected, setSelected] = useState<BugReportRow | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(filters.page) });
    if (filters.status) params.set("status", filters.status);
    if (filters.kind) params.set("kind", filters.kind);
    if (filters.club) params.set("clubId", filters.club.id);

    fetch(`/api/admin/bug-reports?${params.toString()}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const body = await response.json().catch(() => null);
        if (!response.ok) throw new Error(body?.error || "Сигналите не бяха заредени.");
        return body as BugReportListResponse;
      })
      .then((body) => {
        setData(body);
        setError(null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Сигналите не бяха заредени.");
        setLoading(false);
      });

    return () => controller.abort();
  }, [filters, reloadKey]);

  const changeFilters = (next: Partial<Filters>) => {
    setLoading(true);
    setError(null);
    setFilters((current) => ({ ...current, page: 1, ...next }));
  };

  const retry = () => {
    setLoading(true);
    setError(null);
    setReloadKey((key) => key + 1);
  };

  const handleSaved = useCallback((report: BugReportRow) => {
    setSelected(report);
    setData((current) => {
      if (!current) return current;
      const previous = current.items.find((item) => item.id === report.id);
      const statusCounts = { ...current.statusCounts };
      if (previous && previous.status !== report.status) {
        statusCounts[previous.status] = Math.max(0, statusCounts[previous.status] - 1);
        statusCounts[report.status] += 1;
      }
      // Keep the row on the page until the next load, so the list does not jump.
      return { ...current, statusCounts, items: current.items.map((item) => (item.id === report.id ? report : item)) };
    });
  }, []);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const allCount = data ? BUG_REPORT_STATUSES.reduce((sum, status) => sum + data.statusCounts[status], 0) : null;

  return (
    <main className={styles.page}>
      <div className={styles.inner}>
        <Link href="/admin/players" className={styles.back}>
          <ChevronLeft size={16} aria-hidden="true" />
          Назад
        </Link>

        <header className={styles.header}>
          <h1 className={styles.title}>Сигнали</h1>
          <p className={styles.subtitle}>Проблеми и предложения от състезатели и треньори</p>
          <div className={styles.titleLine} />
        </header>

        <section className={styles.filters} aria-label="Филтри">
          <div className={styles.tabs} role="group" aria-label="Статус">
            {[...BUG_REPORT_STATUSES, null].map((status) => {
              const count = status ? data?.statusCounts[status] : allCount;
              const active = filters.status === status;
              return (
                <button
                  key={status ?? "all"}
                  type="button"
                  className={`${styles.tab} ${active ? styles.tabActive : ""}`}
                  aria-pressed={active}
                  onClick={() => changeFilters({ status })}
                >
                  {status ? BUG_REPORT_STATUS_LABELS[status] : "Всички"}
                  {count !== undefined && count !== null && <span className={styles.tabCount}>{count}</span>}
                </button>
              );
            })}
          </div>

          <div className={styles.filterRow}>
            <div className={styles.kindFilter} role="group" aria-label="Вид">
              {KIND_FILTERS.map((option) => {
                const active = filters.kind === option.value;
                return (
                  <button
                    key={option.value ?? "all"}
                    type="button"
                    className={`${styles.chip} ${active ? styles.chipActive : ""}`}
                    aria-pressed={active}
                    onClick={() => changeFilters({ kind: option.value })}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            {filters.club && (
              <button
                type="button"
                className={`${styles.chip} ${styles.chipActive} ${styles.clubChip}`}
                onClick={() => changeFilters({ club: null })}
                aria-label={`Премахни филтъра за клуб ${filters.club.name}`}
              >
                <span className={styles.clubChipText}>Клуб: {filters.club.name}</span>
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        </section>

        {loading ? (
          <BugReportListSkeleton />
        ) : error ? (
          <div className={styles.state} role="alert">
            <p className={styles.errorText}>{error}</p>
            <button type="button" className={styles.button} onClick={retry}>
              Опитай отново
            </button>
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className={styles.state}>
            <p className={styles.emptyText}>
              {filters.status ? `Няма сигнали със статус „${BUG_REPORT_STATUS_LABELS[filters.status]}“.` : "Няма сигнали."}
            </p>
          </div>
        ) : (
          <>
            <ul className={styles.list}>
              {data.items.map((report) => (
                <li key={report.id}>
                  <button type="button" className={styles.card} onClick={() => setSelected(report)}>
                    <span className={styles.badges}>
                      <span className={`${styles.badge} ${styles[`kind_${report.kind}`]}`}>
                        {BUG_REPORT_KIND_LABELS[report.kind]}
                      </span>
                      <span className={`${styles.badge} ${styles[`status_${report.status}`]}`}>
                        {BUG_REPORT_STATUS_LABELS[report.status]}
                      </span>
                      {report.topic && <span className={styles.topic}>{BUG_REPORT_TOPIC_LABELS[report.topic]}</span>}
                    </span>
                    <span className={styles.description}>{report.description}</span>
                    <span className={styles.meta}>
                      <span>{reporterText(report)}</span>
                      {report.clubName && <span>{report.clubName}</span>}
                      {report.coachGroupName && <span>{report.coachGroupName}</span>}
                    </span>
                    <span className={styles.footer}>
                      <time dateTime={report.createdAt}>{formatBugReportDate(report.createdAt)}</time>
                      {report.images.length > 0 && (
                        <span className={styles.imageCount}>
                          <ImageIcon size={14} aria-hidden="true" />
                          {report.images.length}
                          <span className={styles.srOnly}> снимки</span>
                        </span>
                      )}
                      {report.adminNote && <span className={styles.noteMark}>Има бележка</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>

            {totalPages > 1 && (
              <nav className={styles.pagination} aria-label="Страници">
                <button
                  type="button"
                  className={styles.button}
                  disabled={filters.page <= 1}
                  onClick={() => { setLoading(true); setFilters((f) => ({ ...f, page: f.page - 1 })); }}
                >
                  <ChevronLeft size={16} aria-hidden="true" />
                  Предишна
                </button>
                <span className={styles.pageInfo}>
                  {filters.page} / {totalPages}
                </span>
                <button
                  type="button"
                  className={styles.button}
                  disabled={filters.page >= totalPages}
                  onClick={() => { setLoading(true); setFilters((f) => ({ ...f, page: f.page + 1 })); }}
                >
                  Следваща
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </nav>
            )}
          </>
        )}
      </div>

      <BugReportDetailDialog
        report={selected}
        onClose={() => setSelected(null)}
        onSaved={handleSaved}
        onFilterClub={(club) => {
          setSelected(null);
          changeFilters({ club });
        }}
      />
    </main>
  );
}
