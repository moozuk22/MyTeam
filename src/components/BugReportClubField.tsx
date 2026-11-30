"use client";

import { useId, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import styles from "./BugReportDialog.module.css";

export type BugReportClubOption = { id: string; name: string };

function normalize(text: string) {
  return text.trim().toLocaleLowerCase("bg");
}

/** Clubs whose name contains the search text. An empty search gives every club. */
export function filterBugReportClubs(clubs: BugReportClubOption[], query: string) {
  const text = normalize(query);
  return text ? clubs.filter((club) => normalize(club.name).includes(text)) : clubs;
}

/**
 * A search field for the optional club of a new report. The value is a club ID or "" (no club).
 * Text that does not match a picked club never becomes the value.
 */
export function BugReportClubField({
  clubs,
  value,
  onChange,
  disabled,
}: {
  clubs: BugReportClubOption[];
  value: string;
  onChange: (clubId: string) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const listId = `${id}-list`;
  const hintId = `${id}-hint`;
  const inputRef = useRef<HTMLInputElement>(null);
  const selected = clubs.find((club) => club.id === value) ?? null;
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  // While the list is closed, the field shows the picked club.
  const text = open ? query : selected?.name ?? "";
  const shown = filterBugReportClubs(clubs, query);

  const show = (nextQuery: string) => {
    setQuery(nextQuery);
    setOpen(true);
    setActive(-1);
  };

  const pick = (club: BugReportClubOption) => {
    onChange(club.id);
    setOpen(false);
    setQuery("");
  };

  const clear = () => {
    onChange("");
    show("");
    inputRef.current?.focus();
  };

  return (
    <div
      className={styles.field}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <label htmlFor={id} className={styles.label}>Клуб (по избор)</label>
      <div className={styles.clubSearch}>
        <Search size={16} aria-hidden="true" className={styles.clubSearchIcon} />
        <input
          ref={inputRef}
          id={id}
          type="text"
          className={styles.clubInput}
          value={text}
          placeholder="Търсете клуб…"
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
          aria-describedby={hintId}
          disabled={disabled}
          onFocus={() => {
            if (!open) show("");
          }}
          onClick={() => {
            if (!open) show("");
          }}
          onChange={(event) => show(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape" && open) {
              // Close only the list. The dialog stays open.
              event.preventDefault();
              event.stopPropagation();
              setOpen(false);
              return;
            }
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              if (!open) {
                show("");
                return;
              }
              if (!shown.length) return;
              const step = event.key === "ArrowDown" ? 1 : -1;
              setActive((current) => (current + step + shown.length) % shown.length);
            } else if (event.key === "Enter" && open) {
              // Enter picks a club. It never sends the form from this field.
              event.preventDefault();
              const club = shown[active] ?? (shown.length === 1 ? shown[0] : null);
              if (club) pick(club);
            }
          }}
        />
        {(selected || (open && query)) && (
          <button
            type="button"
            className={styles.clubClear}
            aria-label={selected ? "Премахни клуба" : "Изчисти търсенето"}
            onPointerDown={(event) => event.preventDefault()}
            onClick={clear}
            disabled={disabled}
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
        <ul id={listId} role="listbox" aria-label="Клубове" className={styles.clubList} hidden={!open}>
          {shown.length ? (
            shown.map((club, index) => (
              <li
                key={club.id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={club.id === value}
                className={`${styles.clubOption} ${index === active ? styles.clubOptionActive : ""} ${club.id === value ? styles.clubOptionSelected : ""}`}
                onPointerDown={(event) => event.preventDefault()}
                onPointerMove={() => setActive(index)}
                onClick={() => pick(club)}
              >
                {club.name}
              </li>
            ))
          ) : (
            <li className={styles.clubEmpty} role="presentation">
              {clubs.length ? "Няма клуб с това име." : "Няма заредени клубове."}
            </li>
          )}
        </ul>
      </div>
      <p id={hintId} className={styles.fieldHint}>
        {selected ? `Избран клуб: ${selected.name}. ` : "Без клуб. "}
        С клуб можете по-късно да го изпратите „За клуба“. Без клуб сигналът остава за екипа.
      </p>
    </div>
  );
}
