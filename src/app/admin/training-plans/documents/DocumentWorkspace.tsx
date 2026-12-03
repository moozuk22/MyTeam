"use client";

import { sessionUrl, type SessionTarget, type TrainingReference } from "@/lib/exercise/trainingSession";
import BackLink from "../BackLink";
import SectionNav from "../SectionNav";
import SubscriptionNotice from "../SubscriptionNotice";

import type { DocumentFacet, DocumentFacets, DocumentPagination } from "@/lib/exercise/documentList";
import { useBrowserDialogs } from "@/components/admin/BrowserDialogProvider";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { ArrowLeft, Check, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Eye, FileText, PenLine, Plus, RefreshCw, Trash2 } from "lucide-react";
import { type CompetitionSeason, type DocumentSummary, type SavedDocument } from "@/lib/exercise/document";
import { deleteQuestion, DocumentCardContent, formatUpdated } from "./DocumentCard";
import FinanceSkeleton from "../../members/_components/FinanceSkeleton";
import DocumentEditor from "./DocumentEditor";
import { documentRequest, withCoachImages } from "./documentRequest";

const DocumentSheet = dynamic(() => import("./DocumentSheet"), {
  ssr: false, loading: () => <FinanceSkeleton variant="form" />,
});

const replaceQuery = (replace?: string) => replace ? `&replace=${replace}` : "";

type Page = { documents: DocumentSummary[]; pagination: DocumentPagination; facets?: DocumentFacets; documentCount?: number };

const initialFilters = { sort: "date", period: "", gameMoment: "", microcycle: "", group: "" };
const facetLabels: Record<DocumentFacet, string> = { period: "Период", gameMoment: "Момент от играта", microcycle: "Микроцикъл", group: "Група" };

function DocumentPaginationControls({ pageNumber, totalPages, disabled, onNavigate }: DocumentPagination & {
  disabled: boolean; onNavigate: (pageNumber: number) => void;
}) {
  const buttons = [
    { label: "Първа страница", Icon: ChevronsLeft, destination: 1, atLimit: pageNumber === 1 },
    { label: "Предишна страница", Icon: ChevronLeft, destination: pageNumber - 1, atLimit: pageNumber === 1 },
    { label: "Следваща страница", Icon: ChevronRight, destination: pageNumber + 1, atLimit: pageNumber === totalPages },
    { label: "Последна страница", Icon: ChevronsRight, destination: totalPages, atLimit: pageNumber === totalPages },
  ];

  return <nav className="td-document-pagination" aria-label="Страници с план-конспекти">
    <span className="td-document-page-number">Страница {pageNumber} от {totalPages}</span>
    <div className="td-document-page-buttons">
      {buttons.map(({ label, Icon, destination, atLimit }) => <button key={label} type="button" className="tp-icon-btn"
        aria-label={label} title={label} disabled={disabled || atLimit} onClick={() => onNavigate(destination)}>
        <Icon size={20} aria-hidden="true" />
      </button>)}
    </div>
  </nav>;
}

function DocumentListSkeleton() {
  return <div className="td-document-grid" role="status" aria-label="Зареждане" aria-busy="true">
    {[0, 1, 2].map((key) => <div key={key} className="td-document-card td-document-card--skeleton" aria-hidden="true">
      <span className="td-skeleton td-skeleton--title" />
      <span className="td-skeleton td-skeleton--meta" />
    </div>)}
  </div>;
}

/** Read-only preview of a plan before the coach links it to the training. */
function DocumentChoice({ item, coach, endpoint, trainingUrl, context, clubLogoUrl, editHref, linking, error, onUse, onBack }: {
  item: DocumentSummary; coach: string | null; endpoint: string;
  /** Reads the training that the plan is for. The preview shows its group, season and numbers, as the editor does. */
  trainingUrl: string;
  context: string; clubLogoUrl?: string; editHref: string; linking: boolean; error: string; onUse: () => void; onBack: () => void;
}) {
  const [document, setDocument] = useState<SavedDocument>();
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const content = useMemo(() => document && withCoachImages(document.content, coach), [document, coach]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const abort = new AbortController();
    void Promise.all([
      documentRequest<{ document: SavedDocument }>(`${endpoint}/${item.id}`, "План-конспектът не може да се зареди.", { signal: abort.signal }, coach),
      documentRequest<TrainingReference>(trainingUrl, "Тренировката не може да се зареди.", { signal: abort.signal }),
    ]).then(([{ document }, training]) => {
      if (abort.signal.aborted) return;
      const { group, season, halfSeason, microcycle, sessionNumber } = training;
      setDocument({ ...document, content: { ...document.content, session: { ...document.content.session, group, season, halfSeason, microcycle, sessionNumber } } });
    }).catch((failure: Error) => { if (!abort.signal.aborted) setLoadError(failure.message); });
    return () => abort.abort();
  }, [endpoint, trainingUrl, item.id, coach, attempt]);

  return <section aria-labelledby="td-choice-title">
    <header className="tp-header">
      <button type="button" className="tp-back-btn" disabled={linking} onClick={onBack}><ArrowLeft size={16} aria-hidden="true" /> Към списъка</button>
      <div className="tp-heading">
        <h1 className="tp-title" id="td-choice-title" ref={heading} tabIndex={-1}><Eye aria-hidden="true" />{item.title}</h1>
        <p>{context}</p>
      </div>
      <div className="td-actions td-choice-actions">
        {linking || !document
          ? <button type="button" className="tp-secondary-btn" disabled><PenLine size={16} aria-hidden="true" />Редактирай</button>
          : <Link className="tp-secondary-btn" href={editHref}><PenLine size={16} aria-hidden="true" />Редактирай</Link>}
        <button type="button" className="tp-primary-btn" disabled={linking || !document} onClick={onUse}>
          <Check size={16} aria-hidden="true" />{linking ? "Добавяне…" : "Използвай този план-конспект"}
        </button>
      </div>
    </header>
    {error && <div role="alert" className="td-feedback">{error}</div>}
    <div className="td-workspace">
      {loadError
        ? <div role="alert" className="td-feedback">{loadError} <button type="button" className="tp-secondary-btn"
            onClick={() => { setLoadError(""); setAttempt((value) => value + 1); }}>Опитай отново</button></div>
        : content
          ? <DocumentSheet content={content} clubLogoUrl={clubLogoUrl} pending={false} printActions={false} />
          : <FinanceSkeleton variant="form" />}
    </div>
  </section>;
}

function DocumentList({ clubId, coach, endpoint, drawingEndpoint, listHref, backHref, context, clubLogoUrl, location, target, replace }: { clubId: string; coach: string | null; endpoint: string; drawingEndpoint: string; listHref: string;
  /** The team page, or the training when the coach chooses a plan for it. */
  backHref: string; context: string; clubLogoUrl?: string; location: string; target?: SessionTarget; replace?: string }) {
  const dialogs = useBrowserDialogs();
  const [page, setPage] = useState<Page>();
  const [filters, setFilters] = useState(initialFilters);
  const [listInfo, setListInfo] = useState<{ facets: DocumentFacets; documentCount?: number }>();
  const [pageNumber, setPageNumber] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  const choose = Boolean(target);
  const [linking, setLinking] = useState(false);
  const [deleting, setDeleting] = useState<string>();
  const [chosen, setChosen] = useState<DocumentSummary>();
  const results = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const abort = new AbortController();
    const query = new URLSearchParams({ ...filters, page: String(pageNumber) });
    void documentRequest<Page>(`${endpoint}?${query}`, "План-конспектите не могат да се заредят.", { signal: abort.signal }, coach)
      .then(result => {
        if (abort.signal.aborted) return;
        setPage(result);
        if (result.facets) setListInfo({ facets: result.facets, documentCount: result.documentCount });
      })
      .catch((failure: Error) => { if (!abort.signal.aborted) setError(failure.message); });
    return () => abort.abort();
  }, [endpoint, pageNumber, attempt, coach, filters]);

  function navigate(next: number) {
    setPage(undefined);
    setError("");
    setPageNumber(next);
    setAttempt((value) => value + 1);
  }

  function changeFilter(field: keyof typeof filters, value: string) {
    setFilters({ ...filters, [field]: value });
    navigate(1);
  }

  async function linkDocument(id: string) {
    if (!target || linking) return;
    setLinking(true);
    setError("");
    try {
      await documentRequest(endpoint, "План-конспектът не може да се свърже.", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ target, linkDocumentId: id, ...(replace && { replaceDocumentId: replace }) }),
      }, coach);
      // Replace the list in the history, so that the browser Back button does not open it again.
      window.location.replace(backHref);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "План-конспектът не може да се свърже.");
      setLinking(false);
    }
  }

  async function remove(item: DocumentSummary) {
    if (deleting || !await dialogs.confirm(deleteQuestion(item))) return;
    setDeleting(item.id);
    setError("");
    try {
      await documentRequest(`${endpoint}/${item.id}?revision=${item.revision}`, "План-конспектът не може да се изтрие.", {
        method: "DELETE",
      }, coach);
      navigate(1);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "План-конспектът не може да се изтрие.");
    } finally {
      setDeleting(undefined);
    }
  }

  const trainingQuery = new URLSearchParams(location);
  for (const [key, value] of Object.entries(target ?? {})) trainingQuery.set(key, value);
  if (chosen && target) return <DocumentChoice item={chosen} coach={coach} endpoint={endpoint}
    trainingUrl={`${drawingEndpoint}/microcycles/session?${trainingQuery}`} context={context} clubLogoUrl={clubLogoUrl}
    editHref={`${sessionUrl("documents", location, target, chosen.id)}&link=1${replaceQuery(replace)}`} linking={linking} error={error} onUse={() => void linkDocument(chosen.id)}
    onBack={() => { if (linking) return; setError(""); setChosen(undefined); }} />;

  return <>
    <header className="tp-header">
      <BackLink className="tp-back-btn" href={backHref}><ArrowLeft size={16} aria-hidden="true" /> {choose ? "Към тренировката" : "Назад"}</BackLink>
      <div className="tp-heading">
        <h1 className="tp-title"><FileText aria-hidden="true" />План-конспекти</h1>
        <p>{context}</p>
      </div>
      <Link className="tp-primary-btn" href={choose ? listHref.replace("document=choose", "document=new") : `${listHref}&document=new`}><Plus size={16} aria-hidden="true" /> {choose ? "Създай нов план-конспект" : "Нов план-конспект"}</Link>
    </header>
    {!choose && <SectionNav location={location} current="documents" documentCount={listInfo?.documentCount} />}
    <SubscriptionNotice clubId={clubId} />
    {choose && <h2>{replace ? "Избери друг план-конспект" : "Избери съществуващ план-конспект"}</h2>}
    <div className="td-document-filters" role="group" aria-label="Филтри за план-конспекти">
      {(Object.keys(facetLabels) as DocumentFacet[]).map(field => {
        const options = listInfo?.facets[field] ?? [];
        const selected = filters[field];
        const id = `td-filter-${field}`;
        return <div className="tp-field" key={field}>
          <label htmlFor={id}><span>{facetLabels[field]}</span></label>
          <select id={id} value={selected} disabled={!options.length && !selected} onChange={event => changeFilter(field, event.target.value)}>
            <option value="">Всички</option>
            {selected && !options.some(option => option.value === selected) && <option value={selected}>{selected}</option>}
            {options.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>;
      })}
      <div className="tp-field">
        <label htmlFor="td-filter-sort"><span>Подреждане</span></label>
        <select id="td-filter-sort" value={filters.sort} onChange={event => changeFilter("sort", event.target.value)}>
          <option value="date">Най-нови</option>
          <option value="date-asc">Най-стари</option>
        </select>
      </div>
    </div>
    <div ref={results} role="region" aria-label="Списък с план-конспекти" tabIndex={-1}>
      {error && <div role="alert" className="td-feedback">
        {error} <button type="button" className="tp-secondary-btn" onClick={() => navigate(pageNumber)}>Обнови списъка</button>
      </div>}
      {!page && !error && <DocumentListSkeleton />}
      {page?.documents.length === 0 && <div className="tp-empty">{filters.period || filters.gameMoment || filters.microcycle || filters.group
        ? "Няма план-конспекти по избраните филтри." : "Няма запазени план-конспекти на тази страница."}</div>}
      {!!page?.documents.length && <ul className="td-document-grid">
        {page.documents.map((item) => {
          const card = <DocumentCardContent item={item} />;
          return <li key={item.id} className="td-document-card">
            {choose
                ? <button type="button" className="td-document-open" disabled={linking} aria-label={`Преглед на ${item.title}`} onClick={() => { setError(""); setChosen(item); }}>{card}</button>
                : <Link className="td-document-open" href={`${listHref}&document=${item.id}`}>{card}</Link>}
            <div className="td-document-footer">
              <time dateTime={item.updatedAt}><RefreshCw size={14} aria-hidden="true" />Обновен {formatUpdated(item.updatedAt)}</time>
              {!choose && !item.readOnly && <button className="tp-danger-btn" type="button" disabled={!!deleting}
                aria-label={deleting === item.id ? undefined : `Изтрий ${item.title}`} onClick={() => void remove(item)}>
                <Trash2 size={16} aria-hidden="true" />{deleting === item.id ? "Изтриване…" : "Изтрий"}
              </button>}
            </div>
          </li>;
        })}
      </ul>}
    </div>
    {page && page.pagination.totalPages > 1 && <DocumentPaginationControls {...page.pagination} disabled={!!deleting}
      onNavigate={(next) => {
        results.current?.focus({ preventScroll: true });
        results.current?.scrollIntoView({ block: "start" });
        navigate(next);
      }} />}
  </>;
}

export default function DocumentWorkspace({ target, clubId, clubName, clubLogoUrl, groupName, competitionSeason, location, selected, link = false, replace, returned }: {
  target?: SessionTarget; clubId: string; clubName: string; clubLogoUrl?: string; groupName?: string; competitionSeason: CompetitionSeason; location: string; selected?: string; link?: boolean;
  /** The plan that the coach replaces in the training. */
  replace?: string;
  /** The exercise that the coach created from the plan, and the section that gets it. */
  returned?: { exercise: string; section: number };
}) {
  const drawingEndpoint = `/api/admin/clubs/${clubId}/training-plans`;
  const coach = new URLSearchParams(location).get("coachGroupId");
  const endpoint = `${drawingEndpoint}/documents`;
  const listHref = `/admin/training-plans/documents?${location}`;
  const [loaded, setLoaded] = useState<SavedDocument>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const documentId = selected;
    if (!documentId || documentId === "new" || documentId === "choose") return;
    const abort = new AbortController();
    void documentRequest<{ document: SavedDocument }>(
      `${endpoint}/${documentId}`, "План-конспектът не може да се зареди.", { signal: abort.signal }, coach,
    ).then(async ({ document }) => {
      if (target) {
        const query = new URLSearchParams(location);
        for (const [key, value] of Object.entries(target)) query.set(key, value);
        const reference = await documentRequest<TrainingReference>(`${drawingEndpoint}/microcycles/session?${query}`,
          "Тренировката не може да се зареди.", { signal: abort.signal });
        if (reference.documentId !== document.id) {
          if (!link) throw new Error("План-конспектът не е за тази тренировка.");
          if (reference.occupied && reference.documentId !== (replace ?? null)) throw new Error("За тренировката вече има план-конспект.");
        }
      }
      if (!abort.signal.aborted) setLoaded(document);
    })
      .catch((failure: Error) => { if (!abort.signal.aborted) setError(failure.message); });
    return () => abort.abort();
  }, [selected, endpoint, attempt, coach, target, location, drawingEndpoint, link, replace]);

  const context = groupName ? `${clubName} · ${groupName}` : clubName;
  return <main className={`tp-page td-page${!selected || selected === "choose" ? " td-library" : ""}`}>
    <div className="tp-inner td-inner">
      {!selected && <DocumentList clubId={clubId} coach={coach} endpoint={endpoint} drawingEndpoint={drawingEndpoint} listHref={listHref} backHref={`/admin/members?${location}`} context={context} location={location} />}
      {selected === "choose" && target && <DocumentList clubId={clubId} target={target} coach={coach} endpoint={endpoint} drawingEndpoint={drawingEndpoint}
        listHref={`${sessionUrl("documents", location, target, "choose")}${replaceQuery(replace)}`} replace={replace}
        backHref={sessionUrl("microcycles", location, target)} context={context} clubLogoUrl={clubLogoUrl} location={location} />}
      {selected && selected !== "choose" && selected !== "new" && !loaded && <section aria-label="План-конспект">
        <header className="tp-header">
          {target
            ? link
              ? <Link replace scroll={false} className="tp-back-btn" href={`${sessionUrl("documents", location, target, "choose")}${replaceQuery(replace)}`}><ArrowLeft size={16} aria-hidden="true" /> Към списъка</Link>
              : <Link replace scroll={false} className="tp-back-btn" href={sessionUrl("microcycles", location, target)}><ArrowLeft size={16} aria-hidden="true" /> Към тренировката</Link>
            : <BackLink className="tp-back-btn" href={listHref}><ArrowLeft size={16} aria-hidden="true" /> Към план-конспектите</BackLink>}
          <div className="tp-heading">
            <h1 className="tp-title"><FileText aria-hidden="true" />План-конспект</h1>
            <p>{context}</p>
          </div>
        </header>
        {error
          ? <div role="alert" className="td-feedback">{error} <button type="button" className="tp-secondary-btn"
              onClick={() => { setError(""); setAttempt((value) => value + 1); }}>Опитай отново</button></div>
          : <FinanceSkeleton variant="form" />}
      </section>}
      {loaded?.readOnly && <section aria-labelledby="td-admin-preview-title">
        <header className="tp-header">
          <BackLink className="tp-back-btn" href={listHref}><ArrowLeft size={16} aria-hidden="true" /> Към план-конспектите</BackLink>
          <div className="tp-heading">
            <h1 className="tp-title" id="td-admin-preview-title"><Eye aria-hidden="true" />{loaded.content.session.title || "План-конспект"}</h1>
            <p>{context}</p>
          </div>
        </header>
        <div className="td-workspace">
          <DocumentSheet content={loaded.content} clubLogoUrl={clubLogoUrl} pending={false} printActions={false} />
        </div>
      </section>}
      {((loaded && !loaded.readOnly) || selected === "new") && <DocumentEditor target={target} clubId={clubId} clubLogoUrl={clubLogoUrl} initial={loaded} groupName={groupName} competitionSeason={competitionSeason} context={context} endpoint={endpoint}
        drawingEndpoint={drawingEndpoint} location={location} listHref={listHref} link={link} replace={replace} returned={returned} />}
    </div>
  </main>;
}
