"use client";

import { useEffect, useId, useRef, useState } from "react";
import { XIcon } from "./members-page-icons";
import { lockCategoryPageScroll } from "./categoryModalScroll";

export default function ConfirmDeleteTeamModal({ teamName, isDeleting, onCancel, onConfirm }: {
  teamName: string;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: (password: string) => Promise<string | void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const passwordInput = useRef<HTMLInputElement>(null);
  const submitting = useRef(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const titleId = useId();
  const passwordId = useId();
  const errorId = useId();
  useEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    element?.showModal();
    passwordInput.current?.focus();
    const unlock = lockCategoryPageScroll(document.body, document.documentElement, window);
    return () => {
      element?.close();
      unlock();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);
  return <dialog ref={dialog} className="amp-modal amp-modal--confirm amp-team-delete-dialog" aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); if (!isDeleting && !submitting.current) onCancel(); }}>
    <h2 className="amp-modal-title" id={titleId}>
      <span className="amp-modal-title-gradient">Потвърди изтриване на отбор</span>
      <button type="button" className="amp-modal-close" onClick={onCancel} aria-label="Затвори" disabled={isDeleting}><XIcon /></button>
    </h2>
    <form className="amp-modal-body" onSubmit={async event => {
      event.preventDefault();
      if (!password || isDeleting || submitting.current) return;
      submitting.current = true;
      setError("");
      try {
        const message = await onConfirm(password);
        if (message) setError(message);
      } catch {
        setError("Възникна грешка при изтриване на отбора.");
      } finally {
        setPassword("");
        submitting.current = false;
      }
    }}>
      <p className="amp-confirm-text">Сигурен ли си, че искаш да изтриеш <strong>{teamName}</strong>?</p>
      <p className="amp-confirm-subtext">Това действие е необратимо и ще изтрие всички състезатели, снимки, плащания, карти и свързани записи.</p>
      <label className="amp-edit-field" htmlFor={passwordId}>
        <span className="amp-lbl">Администраторска парола</span>
        <input ref={passwordInput} id={passwordId} className="amp-edit-input" type="password" autoComplete="current-password" required maxLength={1024}
          value={password} disabled={isDeleting} aria-invalid={!!error} aria-describedby={error ? errorId : undefined}
          onChange={event => { setPassword(event.target.value); setError(""); }} />
      </label>
      {error && <p id={errorId} className="amp-confirm-error" role="alert">{error}</p>}
      <div className="amp-modal-actions">
        <button type="button" className="amp-btn amp-btn--ghost" onClick={onCancel} disabled={isDeleting}>Отказ</button>
        <button type="submit" className="amp-btn amp-btn--danger" disabled={isDeleting || !password}>{isDeleting ? "Изтриване..." : "Изтрий отбора"}</button>
      </div>
    </form>
  </dialog>;
}
