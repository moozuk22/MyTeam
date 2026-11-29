"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { applyCloudinaryTransformToUrl } from "@/lib/cloudinaryImagePath";
import {
  BUG_REPORT_ADMIN_NOTE_MAX,
  BUG_REPORT_KIND_LABELS,
  BUG_REPORT_REPORTER_LABELS,
  BUG_REPORT_STATUS_LABELS,
  BUG_REPORT_STATUSES,
  BUG_REPORT_TOPIC_LABELS,
} from "@/lib/bugReportOptions";
import { bugReportClubHref, formatBugReportDate, isOpenableBugReportPath } from "./bugReportFormat";
import type { BugReportRow, BugReportStatus } from "./types";
import styles from "./BugReports.module.css";

type Props = {
  report: BugReportRow | null;
  onClose: () => void;
  onSaved: (report: BugReportRow) => void;
  onFilterClub: (club: { id: string; name: string }) => void;
};

export default function BugReportDetailDialog({ report, onClose, onSaved, onFilterClub }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [saving, setSaving] = useState(false);
  const open = report !== null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const close = () => {
    if (!saving) onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="bug-report-detail-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      {report && (
        <DetailBody
          key={report.id}
          report={report}
          saving={saving}
          setSaving={setSaving}
          onClose={close}
          onSaved={onSaved}
          onFilterClub={onFilterClub}
        />
      )}
    </dialog>
  );
}

function DetailBody({
  report,
  saving,
  setSaving,
  onClose,
  onSaved,
  onFilterClub,
}: {
  report: BugReportRow;
  saving: boolean;
  setSaving: (value: boolean) => void;
  onClose: () => void;
  onSaved: (report: BugReportRow) => void;
  onFilterClub: (club: { id: string; name: string }) => void;
}) {
  const noteId = useId();
  const [status, setStatus] = useState<BugReportStatus>(report.status);
  const [note, setNote] = useState(report.adminNote ?? "");
  const [error, setError] = useState("");
  const [savedAt, setSavedAt] = useState<string | null>(null);

  const dirty = status !== report.status || note.trim() !== (report.adminNote ?? "");
  const clubHref = bugReportClubHref(report.clubId, report.coachGroupId);

  const save = async () => {
    if (!dirty || saving) return;
    setSaving(true);
    setError("");
    setSavedAt(null);
    try {
      const response = await fetch(`/api/admin/bug-reports/${report.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, adminNote: note }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.report) throw new Error(body?.error || "Промените не бяха запазени. Опитайте отново.");
      const saved = body.report as BugReportRow;
      setNote(saved.adminNote ?? "");
      setSavedAt(saved.updatedAt);
      onSaved(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Промените не бяха запазени. Опитайте отново.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={styles.dialogBody}>
      <div className={styles.dialogHeader}>
        <div className={styles.dialogHeading}>
          <h2 id="bug-report-detail-title" className={styles.dialogTitle}>
            {BUG_REPORT_KIND_LABELS[report.kind]}
            {report.topic ? ` · ${BUG_REPORT_TOPIC_LABELS[report.topic]}` : ""}
          </h2>
          <time className={styles.dialogDate} dateTime={report.createdAt}>
            {formatBugReportDate(report.createdAt)}
          </time>
        </div>
        <button type="button" className={styles.close} onClick={onClose} disabled={saving} aria-label="Затвори">
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      <p className={styles.fullDescription}>{report.description}</p>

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
                src={applyCloudinaryTransformToUrl(image.imageUrl, "c_fill,w_320,h_320,q_auto,f_auto")}
                alt={`Снимка ${index + 1}`}
                loading="lazy"
              />
            </a>
          ))}
        </div>
      )}

      <dl className={styles.context}>
        <dt>Подател</dt>
        <dd>{BUG_REPORT_REPORTER_LABELS[report.reporterType]}</dd>
        {report.playerName && (
          <>
            <dt>{report.reporterType === "player" ? "Състезател" : "Страница на"}</dt>
            <dd>{report.playerName}</dd>
          </>
        )}
        {report.clubName && (
          <>
            <dt>Клуб</dt>
            <dd>{report.clubName}</dd>
          </>
        )}
        {report.coachGroupName && (
          <>
            <dt>Група</dt>
            <dd>{report.coachGroupName}</dd>
          </>
        )}
        {report.pageUrl && (
          <>
            <dt>Страница</dt>
            <dd className={styles.code}>
              {isOpenableBugReportPath(report.pageUrl) ? (
                <a href={report.pageUrl} target="_blank" rel="noopener noreferrer">{report.pageUrl}</a>
              ) : (
                report.pageUrl
              )}
            </dd>
          </>
        )}
        {report.viewport && (
          <>
            <dt>Екран</dt>
            <dd>{report.viewport}</dd>
          </>
        )}
        {report.userAgent && (
          <>
            <dt>Браузър</dt>
            <dd className={styles.code}>{report.userAgent}</dd>
          </>
        )}
      </dl>

      {report.clubId && report.clubName && (
        <div className={styles.contextActions}>
          <button
            type="button"
            className={styles.linkButton}
            disabled={saving}
            onClick={() => onFilterClub({ id: report.clubId!, name: report.clubName! })}
          >
            Само сигнали от този клуб
          </button>
          {clubHref && (
            <Link href={clubHref} className={styles.linkButton} target="_blank" rel="noopener noreferrer">
              {report.coachGroupId ? "Отвори групата" : "Отвори клуба"}
            </Link>
          )}
        </div>
      )}

      <fieldset className={styles.fieldset} disabled={saving}>
        <legend className={styles.label}>Статус</legend>
        <div className={styles.statusOptions}>
          {BUG_REPORT_STATUSES.map((option) => (
            <button
              key={option}
              type="button"
              className={`${styles.chip} ${status === option ? styles.chipActive : ""}`}
              aria-pressed={status === option}
              onClick={() => setStatus(option)}
            >
              {BUG_REPORT_STATUS_LABELS[option]}
            </button>
          ))}
        </div>
      </fieldset>

      <div className={styles.field}>
        <label htmlFor={noteId} className={styles.label}>
          Бележка (вижда се само от админи)
        </label>
        <textarea
          id={noteId}
          className={styles.textarea}
          value={note}
          maxLength={BUG_REPORT_ADMIN_NOTE_MAX}
          disabled={saving}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Например: оправено във версията от 02.12."
        />
      </div>

      {error && <p className={styles.errorText} role="alert">{error}</p>}
      {savedAt && !dirty && !error && (
        <p className={styles.savedText} role="status">Промените са запазени.</p>
      )}

      <div className={styles.actions}>
        <button type="button" className={styles.button} onClick={onClose} disabled={saving}>
          Затвори
        </button>
        <button
          type="button"
          className={`${styles.button} ${styles.primary}`}
          onClick={save}
          disabled={!dirty || saving}
        >
          {saving ? "Запазване…" : "Запази"}
        </button>
      </div>
    </div>
  );
}
