"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, ImageIcon, Plus, SlidersHorizontal, X } from "lucide-react";
import { BugReportDialog } from "@/components/BugReportDialog";
import { DateInput, formatDateInputValue } from "@/components/DateInput";
import {
  BUG_REPORT_ALL_TOPICS,
  BUG_REPORT_KIND_LABELS,
  BUG_REPORT_PRIORITIES,
  BUG_REPORT_PRIORITY_LABELS,
  BUG_REPORT_REPORTER_LABELS,
  BUG_REPORT_STATUS_LABELS,
  BUG_REPORT_STATUSES,
  BUG_REPORT_TOPIC_LABELS,
} from "@/lib/bugReportOptions";
import BugReportDetailDialog from "./BugReportDetailDialog";
import { formatBugReportDate, lastBugReportPage } from "./bugReportFormat";
import type {
  BugReportFacet,
  BugReportKind,
  BugReportListResponse,
  BugReportPriority,
  BugReportReporter,
  BugReportRow,
  BugReportStatus,
  BugReportTopic,
} from "./types";
import styles from "./BugReports.module.css";

type Filters = {
  status: BugReportStatus | null;
  kind: BugReportKind | "";
  topic: BugReportTopic | "";
  reporter: BugReportReporter | "";
  priority: BugReportPriority | "none" | "";
  clubId: string;
  from: string;
  to: string;
  sort: "newest" | "priority";
  page: number;
};

type FilterKey = "kind" | "topic" | "reporter" | "priority" | "clubId" | "from" | "to";

const FILTER_KEYS: FilterKey[] = ["kind", "topic", "reporter", "priority", "clubId", "from", "to"];

const DEFAULT_FILTERS: Filters = {
  status: "new",
  kind: "",
  topic: "",
  reporter: "",
  priority: "",
  clubId: "",
  from: "",
  to: "",
  sort: "newest",
  page: 1,
};

const NO_FILTERS: Pick<Filters, FilterKey> = { kind: "", topic: "", reporter: "", priority: "", clubId: "", from: "", to: "" };

const REPORTER_FILTER_LABELS: Record<BugReportReporter, string> = {
  player: "Състезатели",
  coach: "Треньори",
  admin: "Админи",
};

const PRIORITY_FILTERS: Array<{ value: BugReportPriority | "none"; label: string }> = [
  ...BUG_REPORT_PRIORITIES.map((value) => ({ value, label: BUG_REPORT_PRIORITY_LABELS[value] })),
  { value: "none", label: "Без" },
];

type Club = { id: string; name: string };

/** Changes that came live while the list could not reload by itself. */
type LiveChanges = { created: number };

/** The list request for the filters. Live updates compare it to drop old answers. */
function listQuery(filters: Filters) {
  const params = new URLSearchParams({ page: String(filters.page), sort: filters.sort });
  if (filters.status) params.set("status", filters.status);
  for (const key of FILTER_KEYS) {
    if (filters[key]) params.set(key, filters[key]);
  }
  return params.toString();
}

function liveChangesText(changes: LiveChanges) {
  if (changes.created === 0) return "Има промени в сигналите.";
  return changes.created === 1 ? "Има 1 нов сигнал." : `Има ${changes.created} нови сигнала.`;
}

function reporterText(report: BugReportRow) {
  const who = BUG_REPORT_REPORTER_LABELS[report.reporterType];
  return report.reporterType === "player" && report.playerName ? `${who}: ${report.playerName}` : who;
}

function countText(count: number) {
  return count === 1 ? "1 сигнал" : `${count} сигнала`;
}

/** Short labels for the active filters, shown over the list. */
function activeFilterLabels(filters: Filters, clubs: Club[]): Array<{ key: FilterKey; label: string }> {
  const labels: Array<{ key: FilterKey; label: string }> = [];
  if (filters.kind) labels.push({ key: "kind", label: `Вид: ${BUG_REPORT_KIND_LABELS[filters.kind]}` });
  if (filters.topic) labels.push({ key: "topic", label: `Тема: ${BUG_REPORT_TOPIC_LABELS[filters.topic]}` });
  if (filters.reporter) labels.push({ key: "reporter", label: `Подател: ${REPORTER_FILTER_LABELS[filters.reporter]}` });
  if (filters.priority) {
    labels.push({
      key: "priority",
      label: filters.priority === "none" ? "Без приоритет" : `Приоритет: ${BUG_REPORT_PRIORITY_LABELS[filters.priority]}`,
    });
  }
  if (filters.clubId) labels.push({ key: "clubId", label: `Клуб: ${clubs.find((club) => club.id === filters.clubId)?.name ?? "избран"}` });
  if (filters.from) labels.push({ key: "from", label: `От ${formatDateInputValue(filters.from)}` });
  if (filters.to) labels.push({ key: "to", label: `До ${formatDateInputValue(filters.to)}` });
  return labels;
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

/** "Плащания (4)". No number while the counts are not known. */
function withCount(label: string, count: number | undefined) {
  return count === undefined ? label : `${label} (${count})`;
}

function SelectField<T extends string>({
  label,
  value,
  onChange,
  options,
  allLabel,
  facet,
}: {
  label: string;
  value: T | "";
  onChange: (value: T | "") => void;
  options: Array<{ value: T; label: string }>;
  allLabel: string;
  facet: BugReportFacet | undefined;
}) {
  const id = useId();
  return (
    <div className={styles.filterField}>
      <label htmlFor={id} className={styles.label}>{label}</label>
      <select
        id={id}
        className={`${styles.select} ${value ? styles.selectActive : ""}`}
        value={value}
        onChange={(event) => onChange(event.target.value as T | "")}
      >
        <option value="">{withCount(allLabel, facet?.all)}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {withCount(option.label, facet ? facet.values[option.value] ?? 0 : undefined)}
          </option>
        ))}
      </select>
    </div>
  );
}

export default function BugReportsClient() {
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [data, setData] = useState<BugReportListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selected, setSelected] = useState<BugReportRow | null>(null);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [clubsKey, setClubsKey] = useState(0);
  const [newReportOpen, setNewReportOpen] = useState(false);
  // Every club, for the club field of a new report. Loaded the first time the form opens.
  const [allClubs, setAllClubs] = useState<Club[] | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  // A save can move a report out of the current filters. Reload the list when the dialog closes.
  const savedSinceOpen = useRef(false);
  // A live change came while the dialog was open on page 1. Reload the list when the dialog closes.
  const liveSinceOpen = useRef(false);
  const [liveChanges, setLiveChanges] = useState<LiveChanges | null>(null);
  const filtersRef = useRef(filters);
  const selectedRef = useRef(selected);
  const loadingRef = useRef(loading);
  useEffect(() => {
    filtersRef.current = filters;
    selectedRef.current = selected;
    loadingRef.current = loading;
  }, [filters, selected, loading]);
  const fromId = useId();
  const toId = useId();
  const sortId = useId();
  const panelId = useId();

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/admin/bug-reports/clubs", { cache: "no-store", signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { clubs?: Club[] } | null) => setClubs(Array.isArray(body?.clubs) ? body.clubs : []))
      .catch(() => {
        // The club filter stays empty. The other filters still work.
      });
    return () => controller.abort();
  }, [clubsKey]);

  const openNewReport = () => {
    setNewReportOpen(true);
    if (allClubs) return;
    fetch("/api/admin/bug-reports/clubs?all=1", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { clubs?: Club[] } | null) => {
        if (Array.isArray(body?.clubs)) setAllClubs(body.clubs);
      })
      .catch(() => {
        // The form then has only "Без клуб". The report can still be sent.
      });
  };

  const closeNewReport = () => {
    setNewReportOpen(false);
    // A report for a new club adds that club to the club filter. The list itself updates through the live events.
    setClubsKey((key) => key + 1);
  };

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/admin/bug-reports?${listQuery(filters)}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const body = await response.json().catch(() => null);
        if (!response.ok) throw new Error(body?.error || "Сигналите не бяха заредени.");
        return body as BugReportListResponse;
      })
      .then((body) => {
        const lastPage = lastBugReportPage(body.total, body.pageSize);
        if (body.items.length === 0 && filters.page > lastPage) {
          // The page became empty, for example after reports left this status. Show the last page.
          setFilters((current) => ({ ...current, page: lastPage }));
          return;
        }
        setData(body);
        setError(null);
        setLoading(false);
        setLiveChanges(null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Сигналите не бяха заредени.");
        setLoading(false);
      });

    return () => controller.abort();
  }, [filters, reloadKey]);

  // Live updates: the server sends an event when a report is added or changed.
  // The counts update at once. The list updates at once only on page 1 with no dialog open.
  // On other pages a bar asks first, so the list does not move while the admin reads it.
  useEffect(() => {
    let created = 0;
    // Changes that the list does not show yet. An update of the report open in the dialog is not one:
    // the dialog shows it, and the list reloads when the dialog closes.
    let listChanges = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | null = null;
    let reconnecting = false;

    const refresh = () => {
      const shown = filtersRef.current;
      const query = listQuery(shown);
      const newReports = created;
      const changesForList = listChanges;
      created = 0;
      listChanges = 0;
      // A filter change already loads new data.
      if (loadingRef.current) return;
      controller?.abort();
      const current = new AbortController();
      controller = current;
      fetch(`/api/admin/bug-reports?${query}`, { cache: "no-store", signal: current.signal })
        .then((response) => (response.ok ? (response.json() as Promise<BugReportListResponse>) : null))
        .then((body) => {
          if (!body || loadingRef.current || listQuery(filtersRef.current) !== query) return;
          if (shown.page === 1 && !selectedRef.current) {
            setData(body);
            return;
          }
          setData((previous) => (previous ? { ...previous, total: body.total, statusCounts: body.statusCounts, facets: body.facets } : previous));
          if (shown.page === 1 || changesForList === 0) {
            liveSinceOpen.current = true;
          } else {
            setLiveChanges((previous) => ({ created: (previous?.created ?? 0) + newReports }));
          }
        })
        .catch(() => {
          // The next event or a manual reload loads the list again.
        });
    };

    // Several events in a short time cause one request.
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(refresh, 300);
    };

    const source = new EventSource("/api/admin/bug-reports/events", { withCredentials: true });
    source.onmessage = (event) => {
      let payload: { type?: unknown; change?: unknown; reportId?: unknown } | null = null;
      try {
        payload = JSON.parse(event.data);
      } catch {
        return;
      }
      if (payload?.type !== "bug-report-changed") return;
      if (payload.change === "created") created += 1;
      if (payload.change === "created" || payload.reportId !== selectedRef.current?.id) listChanges += 1;
      schedule();
    };
    source.onopen = () => {
      // Events can be lost while the connection is down.
      if (reconnecting) {
        listChanges += 1;
        schedule();
      }
      reconnecting = false;
    };
    source.onerror = () => {
      // The browser connects again by itself.
      reconnecting = true;
    };

    return () => {
      if (timer) clearTimeout(timer);
      controller?.abort();
      source.close();
    };
  }, []);

  const showLiveChanges = () => {
    if (liveChanges && liveChanges.created > 0) {
      // With newest first, new reports are on page 1.
      goToPage(1);
    } else {
      retry();
    }
  };

  const changeFilters = (next: Partial<Filters>) => {
    setLoading(true);
    setError(null);
    setFilters((current) => ({ ...current, page: 1, ...next }));
  };

  const goToPage = (page: number) => {
    setLoading(true);
    setFilters((current) => ({ ...current, page }));
  };

  const retry = () => {
    setLoading(true);
    setError(null);
    setReloadKey((key) => key + 1);
  };

  const closeDetails = () => {
    setSelected(null);
    if (savedSinceOpen.current || liveSinceOpen.current) {
      savedSinceOpen.current = false;
      liveSinceOpen.current = false;
      setLoading(true);
      setReloadKey((key) => key + 1);
    }
  };

  const handleSaved = useCallback((report: BugReportRow) => {
    savedSinceOpen.current = true;
    setSelected(report);
    setData((current) => {
      if (!current) return current;
      const previous = current.items.find((item) => item.id === report.id);
      const statusCounts = { ...current.statusCounts };
      if (previous && previous.status !== report.status) {
        statusCounts[previous.status] = Math.max(0, statusCounts[previous.status] - 1);
        statusCounts[report.status] += 1;
      }
      // Keep the row until the dialog closes, so the list does not change under the dialog.
      return { ...current, statusCounts, items: current.items.map((item) => (item.id === report.id ? report : item)) };
    });
  }, []);

  const totalPages = data ? lastBugReportPage(data.total, data.pageSize) : 1;
  const allCount = data ? BUG_REPORT_STATUSES.reduce((sum, status) => sum + data.statusCounts[status], 0) : null;
  const activeFilters = activeFilterLabels(filters, clubs);

  return (
    <main className={styles.page}>
      <div className={styles.inner}>
        <Link href="/admin/players" className={styles.back}>
          <ChevronLeft size={16} aria-hidden="true" />
          Назад
        </Link>

        <div className={styles.top}>
          <header className={styles.header}>
            <div className={styles.titleRow}>
              <h1 className={styles.title}>Сигнали</h1>
              <button type="button" className={`${styles.button} ${styles.primary} ${styles.newReport}`} onClick={openNewReport}>
                <Plus size={16} aria-hidden="true" />
                Нов сигнал
              </button>
            </div>
            <p className={styles.subtitle}>Проблеми и предложения от състезатели и треньори</p>
            <div className={styles.titleLine} />
          </header>

          <div className={styles.toolbar}>
            <button
              type="button"
              className={`${styles.chip} ${styles.filterToggle} ${activeFilters.length ? styles.chipActive : ""}`}
              aria-expanded={filtersOpen}
              aria-controls={panelId}
              onClick={() => setFiltersOpen((open) => !open)}
            >
              <SlidersHorizontal size={16} aria-hidden="true" />
              Филтри
              {activeFilters.length > 0 && <span className={styles.filterCount}>{activeFilters.length}</span>}
            </button>
            <div className={styles.sortField}>
              <label htmlFor={sortId} className={styles.sortLabel}>Подреди</label>
              <select
                id={sortId}
                className={styles.select}
                value={filters.sort}
                onChange={(event) => changeFilters({ sort: event.target.value === "priority" ? "priority" : "newest" })}
              >
                <option value="newest">Най-нови</option>
                <option value="priority">По приоритет</option>
              </select>
            </div>
          </div>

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
        </div>

        <div className={styles.layout}>
          <aside
            id={panelId}
            aria-label="Филтри"
            className={`${styles.sidebar} ${filtersOpen ? styles.sidebarOpen : ""}`}
          >
            <div className={styles.sidebarHeader}>
              <span className={styles.sidebarTitle}>Филтри</span>
              {activeFilters.length > 0 && (
                <button type="button" className={styles.linkButton} onClick={() => changeFilters(NO_FILTERS)}>
                  Изчисти
                </button>
              )}
            </div>
            <SelectField
              label="Вид"
              value={filters.kind}
              allLabel="Всички видове"
              options={(Object.keys(BUG_REPORT_KIND_LABELS) as BugReportKind[]).map((value) => ({ value, label: BUG_REPORT_KIND_LABELS[value] }))}
              facet={data?.facets?.kind}
              onChange={(kind) => changeFilters({ kind })}
            />
            <SelectField
              label="Тема"
              value={filters.topic}
              allLabel="Всички теми"
              options={BUG_REPORT_ALL_TOPICS.map((value) => ({ value, label: BUG_REPORT_TOPIC_LABELS[value] }))}
              facet={data?.facets?.topic}
              onChange={(topic) => changeFilters({ topic })}
            />
            <SelectField
              label="Подател"
              value={filters.reporter}
              allLabel="Всички податели"
              options={(Object.keys(REPORTER_FILTER_LABELS) as BugReportReporter[]).map((value) => ({ value, label: REPORTER_FILTER_LABELS[value] }))}
              facet={data?.facets?.reporter}
              onChange={(reporter) => changeFilters({ reporter })}
            />
            <fieldset className={styles.filterFieldset}>
              <legend className={styles.label}>Приоритет</legend>
              <div className={styles.priorityChips}>
                {PRIORITY_FILTERS.map((option) => {
                  const active = filters.priority === option.value;
                  const priorityFacet = data?.facets?.priority;
                  const count = priorityFacet ? priorityFacet.values[option.value] ?? 0 : undefined;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      className={`${styles.priorityChip} ${active ? styles[`tone_${option.value}`] : ""}`}
                      aria-pressed={active}
                      onClick={() => changeFilters({ priority: active ? "" : option.value })}
                    >
                      {option.label}
                      {count !== undefined && <span className={styles.priorityCount}>{count}</span>}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <SelectField
              label="Клуб"
              value={filters.clubId}
              allLabel="Всички клубове"
              options={clubs.map((club) => ({ value: club.id, label: club.name }))}
              facet={data?.facets?.club}
              onChange={(clubId) => changeFilters({ clubId })}
            />
            <div className={styles.filterField}>
              <label htmlFor={fromId} className={styles.label}>От дата</label>
              <DateInput
                id={fromId}
                className={`${styles.select} ${filters.from ? styles.selectActive : ""}`}
                value={filters.from}
                max={filters.to || undefined}
                onValueChange={(from) => changeFilters({ from })}
              />
            </div>
            <div className={styles.filterField}>
              <label htmlFor={toId} className={styles.label}>До дата</label>
              <DateInput
                id={toId}
                className={`${styles.select} ${filters.to ? styles.selectActive : ""}`}
                value={filters.to}
                min={filters.from || undefined}
                onValueChange={(to) => changeFilters({ to })}
              />
            </div>
          </aside>

          <section className={styles.results} aria-label="Сигнали">
            <div className={styles.resultBar}>
              {data && !loading && !error && <span className={styles.resultCount}>{countText(data.total)}</span>}
              <span className={styles.kindLegend} aria-hidden="true">
                <span className={`${styles.kindSwatch} ${styles.swatch_problem}`} />
                {BUG_REPORT_KIND_LABELS.problem}
                <span className={`${styles.kindSwatch} ${styles.swatch_suggestion}`} />
                {BUG_REPORT_KIND_LABELS.suggestion}
              </span>
              {activeFilters.map((filter) => (
                <button
                  key={filter.key}
                  type="button"
                  className={`${styles.activeFilter} ${filter.key === "priority" && filters.priority ? styles[`tone_${filters.priority}`] : ""}`}
                  onClick={() => changeFilters({ [filter.key]: "" })}
                  aria-label={`Премахни филтъра ${filter.label}`}
                >
                  {filter.label}
                  <X size={13} aria-hidden="true" />
                </button>
              ))}
            </div>

            {liveChanges && !loading && !error && (
              <div className={styles.liveBar} role="status">
                <span>{liveChangesText(liveChanges)}</span>
                <button type="button" className={styles.liveButton} onClick={showLiveChanges}>
                  {liveChanges.created > 0 ? "Покажи" : "Обнови"}
                </button>
              </div>
            )}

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
                  {filters.status ? `Няма сигнали със статус „${BUG_REPORT_STATUS_LABELS[filters.status]}“` : "Няма сигнали"}
                  {activeFilters.length > 0 ? " за избраните филтри." : "."}
                </p>
              </div>
            ) : (
              <>
                <ul className={styles.list}>
                  {data.items.map((report) => (
                    <li key={report.id}>
                      <button
                        type="button"
                        className={`${styles.card} ${styles[`card_${report.kind}`]}`}
                        onClick={() => setSelected(report)}
                      >
                        {/* The card colour shows the kind. Screen readers get it as text. */}
                        <span className={styles.srOnly}>{BUG_REPORT_KIND_LABELS[report.kind]}: </span>
                        <span className={styles.badges}>
                          {report.priority && (
                            <span className={`${styles.badge} ${styles[`tone_${report.priority}`]}`}>
                              {BUG_REPORT_PRIORITY_LABELS[report.priority]}
                              <span className={styles.srOnly}> приоритет</span>
                            </span>
                          )}
                          <span className={`${styles.badge} ${styles[`tone_${report.status}`]}`}>
                            {BUG_REPORT_STATUS_LABELS[report.status]}
                          </span>
                          {report.topic && <span className={styles.topic}>{BUG_REPORT_TOPIC_LABELS[report.topic]}</span>}
                          <time className={styles.date} dateTime={report.createdAt}>{formatBugReportDate(report.createdAt)}</time>
                        </span>
                        <span className={styles.description}>{report.description}</span>
                        <span className={styles.meta}>
                          <span>{reporterText(report)}</span>
                          {report.clubName && <span>{report.clubName}</span>}
                          {report.coachGroupName && <span>{report.coachGroupName}</span>}
                          {report.images.length > 0 && (
                            <span className={styles.imageCount}>
                              <ImageIcon size={14} aria-hidden="true" />
                              {report.images.length}
                              <span className={styles.srOnly}> снимки</span>
                            </span>
                          )}
                          {report.clubResolvedAt && report.status === "resolved" && (
                            <span className={styles.clubResolved}>Решен от клуба</span>
                          )}
                          {report.adminNote && <span className={styles.noteMark}>Има бележка</span>}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>

                {totalPages > 1 && (
                  <nav className={styles.pagination} aria-label="Страници">
                    <button type="button" className={styles.button} disabled={filters.page <= 1} onClick={() => goToPage(filters.page - 1)}>
                      <ChevronLeft size={16} aria-hidden="true" />
                      Предишна
                    </button>
                    <span className={styles.pageInfo}>
                      {filters.page} / {totalPages}
                    </span>
                    <button type="button" className={styles.button} disabled={filters.page >= totalPages} onClick={() => goToPage(filters.page + 1)}>
                      Следваща
                      <ChevronRight size={16} aria-hidden="true" />
                    </button>
                  </nav>
                )}
              </>
            )}
          </section>
        </div>
      </div>

      <BugReportDetailDialog report={selected} onClose={closeDetails} onSaved={handleSaved} />
      <BugReportDialog open={newReportOpen} onClose={closeNewReport} source="staff" clubOptions={allClubs ?? []} />
    </main>
  );
}
