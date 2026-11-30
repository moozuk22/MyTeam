"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { ImagePlus, X } from "lucide-react";
import {
  BUG_REPORT_DESCRIPTION_MAX,
  BUG_REPORT_DESCRIPTION_MIN,
  BUG_REPORT_KIND_LABELS,
  BUG_REPORT_MAX_IMAGES,
  BUG_REPORT_TOPIC_LABELS,
  BUG_REPORT_TOPICS,
  type BugReportAudience,
} from "@/lib/bugReportOptions";
import { MESSAGE_IMAGE_ACCEPT, validateMessageImage } from "@/lib/messageImage";
import { BugReportClubField } from "./BugReportClubField";
import styles from "./BugReportDialog.module.css";

type Kind = keyof typeof BUG_REPORT_KIND_LABELS;
type Topic = keyof typeof BUG_REPORT_TOPIC_LABELS;

type Props = {
  open: boolean;
  onClose: () => void;
  source: BugReportAudience;
  /** Player reports: the card of the open member page. */
  cardCode?: string;
  /** Staff reports: the club of the open page, as context only. */
  clubId?: string | null;
  /** Staff reports: the coach group of the open page, as context only. */
  coachGroupId?: string | null;
  /**
   * Admin page only: the clubs for an optional club field. When given, the dialog shows the field
   * and sends the selected club instead of `clubId`.
   */
  clubOptions?: Array<{ id: string; name: string }>;
};

type Attachment = { file: File; previewUrl: string };

const subscribeToNothing = () => () => {};

/** Render under <body>, so that page styles such as `.amp-page button` do not apply. */
export function BugReportDialog(props: Props) {
  const isBrowser = useSyncExternalStore(subscribeToNothing, () => true, () => false);
  return isBrowser ? createPortal(<BugReportDialogPanel {...props} />, document.body) : null;
}

export function BugReportDialogPanel({ open, onClose, source, cardCode, clubId, coachGroupId, clubOptions }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const hintId = useId();
  const [selectedClubId, setSelectedClubId] = useState("");
  const [kind, setKind] = useState<Kind>("problem");
  const [topic, setTopic] = useState<Topic | null>(null);
  const [description, setDescription] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // Start with an empty form each time the dialog opens after a sent report.
  useEffect(() => {
    if (open && sent) {
      setSent(false);
      setKind("problem");
      setTopic(null);
      setDescription("");
      setSelectedClubId("");
      setError("");
      setAttachments((current) => {
        current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
        return [];
      });
    }
    // Reset only when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const attachmentsRef = useRef(attachments);
  attachmentsRef.current = attachments;
  useEffect(() => () => attachmentsRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl)), []);

  const close = () => {
    if (submitting) return;
    onClose();
  };

  const addFiles = (files: FileList | null) => {
    if (!files) return;
    setError("");
    const next = [...attachments];
    for (const file of Array.from(files)) {
      if (next.length >= BUG_REPORT_MAX_IMAGES) {
        setError(`Можете да прикачите до ${BUG_REPORT_MAX_IMAGES} снимки.`);
        break;
      }
      if (!validateMessageImage(file)) {
        setError("Изберете JPG, PNG или WebP снимки до 9 MB.");
        continue;
      }
      next.push({ file, previewUrl: URL.createObjectURL(file) });
    }
    setAttachments(next);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removeAttachment = (index: number) => {
    setAttachments((current) => {
      URL.revokeObjectURL(current[index].previewUrl);
      return current.filter((_, itemIndex) => itemIndex !== index);
    });
  };

  const trimmedLength = description.trim().length;
  const canSubmit = trimmedLength >= BUG_REPORT_DESCRIPTION_MIN && !submitting;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSubmit) {
      setError(`Опишете проблема с поне ${BUG_REPORT_DESCRIPTION_MIN} символа.`);
      return;
    }
    setSubmitting(true);
    setError("");
    const form = new FormData();
    form.set("source", source);
    // For staff on a member page, the card tells which player the report is about.
    if (cardCode) form.set("cardCode", cardCode);
    const reportClubId = clubOptions ? selectedClubId : clubId;
    if (source === "staff" && reportClubId) form.set("clubId", reportClubId);
    if (source === "staff" && coachGroupId) form.set("coachGroupId", coachGroupId);
    form.set("kind", kind);
    if (topic) form.set("topic", topic);
    form.set("description", description.trim());
    form.set("pageUrl", `${window.location.pathname}${window.location.search}`);
    form.set("viewport", `${window.innerWidth}x${window.innerHeight}`);
    attachments.forEach((item) => form.append("images", item.file));

    try {
      const response = await fetch("/api/bug-reports", { method: "POST", body: form, credentials: "include" });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        setError(payload?.error || "Сигналът не беше изпратен. Опитайте отново.");
        return;
      }
      setSent(true);
    } catch {
      setError("Няма връзка. Проверете интернета и опитайте отново.");
    } finally {
      setSubmitting(false);
    }
  };

  const topics = BUG_REPORT_TOPICS[source];

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className={styles.header}>
        <h2 id={titleId} className={styles.title}>{clubOptions ? "Нов сигнал" : "Докладвай проблем"}</h2>
        <button type="button" className={styles.close} aria-label="Затвори" onClick={close} disabled={submitting}>
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      {sent ? (
        <div className={styles.success} role="status">
          {clubOptions ? (
            <>
              <p className={styles.successTitle}>Сигналът е добавен.</p>
              <p className={styles.successText}>Ще го намерите в „Нов“.</p>
            </>
          ) : (
            <>
              <p className={styles.successTitle}>Благодарим! Получихме сигнала.</p>
              <p className={styles.successText}>Ще го прегледаме възможно най-скоро.</p>
            </>
          )}
          <button type="button" className={`${styles.button} ${styles.primary}`} onClick={close}>
            Затвори
          </button>
        </div>
      ) : (
        <form className={styles.form} onSubmit={(event) => void submit(event)} noValidate>
          <fieldset className={styles.fieldset}>
            <legend className={styles.label}>Вид</legend>
            <div className={styles.segmented}>
              {(Object.keys(BUG_REPORT_KIND_LABELS) as Kind[]).map((value) => (
                <label key={value} className={`${styles.segment} ${kind === value ? styles.segmentActive : ""}`}>
                  <input
                    type="radio"
                    name="bug-report-kind"
                    value={value}
                    checked={kind === value}
                    onChange={() => setKind(value)}
                    disabled={submitting}
                  />
                  {BUG_REPORT_KIND_LABELS[value]}
                </label>
              ))}
            </div>
          </fieldset>

          {clubOptions && (
            <BugReportClubField clubs={clubOptions} value={selectedClubId} onChange={setSelectedClubId} disabled={submitting} />
          )}

          <fieldset className={styles.fieldset}>
            <legend className={styles.label}>Тема (по избор)</legend>
            <div className={styles.chips}>
              {topics.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={`${styles.chip} ${topic === value ? styles.chipActive : ""}`}
                  aria-pressed={topic === value}
                  onClick={() => setTopic((current) => (current === value ? null : value))}
                  disabled={submitting}
                >
                  {BUG_REPORT_TOPIC_LABELS[value]}
                </button>
              ))}
            </div>
          </fieldset>

          <div className={styles.field}>
            <label htmlFor={descriptionId} className={styles.label}>Описание</label>
            <textarea
              id={descriptionId}
              className={styles.textarea}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={BUG_REPORT_DESCRIPTION_MAX}
              rows={5}
              required
              aria-describedby={hintId}
              placeholder={kind === "problem" ? "Какво направихте и какво се случи?" : "Какво бихте искали да подобрим?"}
              disabled={submitting}
            />
            <p id={hintId} className={styles.hint}>
              {trimmedLength < BUG_REPORT_DESCRIPTION_MIN
                ? `Поне ${BUG_REPORT_DESCRIPTION_MIN} символа`
                : `${description.length}/${BUG_REPORT_DESCRIPTION_MAX}`}
            </p>
          </div>

          <div className={styles.field}>
            <span className={styles.label}>Снимки (по избор, до {BUG_REPORT_MAX_IMAGES})</span>
            {attachments.length > 0 && (
              <div className={styles.attachments}>
                {attachments.map((item, index) => (
                  <div key={item.previewUrl} className={styles.thumb}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={item.previewUrl} alt={`Снимка ${index + 1}`} />
                    <button
                      type="button"
                      className={styles.thumbRemove}
                      aria-label={`Премахни снимка ${index + 1}`}
                      onClick={() => removeAttachment(index)}
                      disabled={submitting}
                    >
                      <X size={14} aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            {attachments.length < BUG_REPORT_MAX_IMAGES && (
              <button
                type="button"
                className={styles.addImage}
                onClick={() => fileInputRef.current?.click()}
                disabled={submitting}
              >
                <ImagePlus size={18} aria-hidden="true" />
                <span>{attachments.length === 0 ? "Добави снимка" : "Добави още"}</span>
              </button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept={MESSAGE_IMAGE_ACCEPT}
              multiple
              hidden
              onChange={(event) => addFiles(event.target.files)}
            />
          </div>

          {error && <p className={styles.error} role="alert">{error}</p>}

          <div className={styles.actions}>
            <button type="button" className={`${styles.button} ${styles.ghost}`} onClick={close} disabled={submitting}>
              Отказ
            </button>
            <button type="submit" className={`${styles.button} ${styles.primary}`} disabled={submitting}>
              {submitting ? "Изпращане…" : "Изпрати"}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
