"use client";

import { useState } from "react";
import type { LinkedTrainingGroup } from "@/lib/clubFees";

const CLUB_LEVEL = "club";

/** True when another admin already moved or deleted the training group, so it is no longer in this coach group. */
export function isNoLongerInCoachGroup(status: number, data: unknown) {
  const code = (data as { code?: unknown } | null)?.code;
  return (status === 409 && code === "already_moved") || (status === 404 && code === "training_group_missing");
}

/** True when the target coach group was deleted: the panel loads the coach groups again. */
export function isTargetGone(status: number, data: unknown) {
  return (status === 404 || status === 409) && (data as { code?: unknown } | null)?.code === "target_missing";
}

/** The request body: the target, and the coach group the training group must still be in. */
export function trainingGroupMoveBody(selected: string, fromCoachGroupId: string) {
  return { coachGroupId: selected === CLUB_LEVEL ? null : selected, fromCoachGroupId };
}

/**
 * Shown when a coach group cannot be deleted because training groups belong to it.
 * Each training group moves with all its players, trainings and attendance history.
 */
export function CoachGroupTrainingGroupsMove({
  clubId,
  coachGroupId,
  coachGroups,
  trainingGroups,
  onMoved,
  onTargetGone,
  onMoveStart,
}: {
  clubId: string;
  coachGroupId: string;
  coachGroups: { id: string; name: string }[];
  trainingGroups: LinkedTrainingGroup[];
  onMoved: (trainingGroupId: string) => void;
  onTargetGone: () => void;
  /** Runs before the request, because the server publishes its event before it answers. */
  onMoveStart?: () => void;
}) {
  const targets = coachGroups.filter((group) => group.id !== coachGroupId);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [movingId, setMovingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function move(trainingGroup: LinkedTrainingGroup) {
    if (movingId) return;
    const target = selected[trainingGroup.id] ?? CLUB_LEVEL;
    setMovingId(trainingGroup.id);
    setError("");
    onMoveStart?.();
    try {
      const response = await fetch(
        `/api/admin/clubs/${encodeURIComponent(clubId)}/custom-training-groups/${encodeURIComponent(trainingGroup.id)}/coach-group`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(trainingGroupMoveBody(target, coachGroupId)),
        },
      );
      const data = await response.json().catch(() => ({}));
      if (isNoLongerInCoachGroup(response.status, data)) {
        // Remove the row and load the lists again, then show why.
        onMoved(trainingGroup.id);
        setError(typeof data?.error === "string" ? data.error : "Тренировъчната група вече е преместена.");
        return;
      }
      if (isTargetGone(response.status, data)) {
        // Remove the deleted target from the choice and load the coach groups again.
        setSelected((previous) => {
          const next = { ...previous };
          delete next[trainingGroup.id];
          return next;
        });
        onTargetGone();
      }
      if (!response.ok) throw new Error(typeof data?.error === "string" ? data.error : "Грешка при преместване на групата.");
      onMoved(trainingGroup.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Грешка при преместване на групата.");
    } finally {
      setMovingId(null);
    }
  }

  return (
    <section
      aria-label="Преместване на тренировъчните групи"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "8px",
        padding: "10px 12px",
        borderRadius: "8px",
        border: "1px solid rgba(255,255,255,0.08)",
        background: "rgba(255,255,255,0.02)",
      }}
    >
      {trainingGroups.length === 0 ? (
        <p className="amp-confirm-text" role="status" style={{ margin: 0 }}>
          Всички тренировъчни групи са преместени. Сега можете да изтриете групата.
        </p>
      ) : (
        <>
          <p className="amp-confirm-text" style={{ margin: 0 }}>
            Преместете тренировъчните групи. Състезателите, тренировките и историята на присъствията остават в групата.
          </p>
          {trainingGroups.map((trainingGroup) => {
            const selectId = `move-training-group-${trainingGroup.id}`;
            return (
              <div key={trainingGroup.id} style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: "8px" }}>
                <label htmlFor={selectId} style={{ flex: "1 1 180px", minWidth: 0, display: "flex", flexDirection: "column", gap: "4px" }}>
                  <span className="amp-lbl" style={{ whiteSpace: "normal", overflowWrap: "anywhere" }}>{trainingGroup.name}</span>
                  <select
                    id={selectId}
                    className="amp-edit-input"
                    value={selected[trainingGroup.id] ?? CLUB_LEVEL}
                    disabled={Boolean(movingId)}
                    onChange={(event) => setSelected((previous) => ({ ...previous, [trainingGroup.id]: event.target.value }))}
                  >
                    <option value={CLUB_LEVEL}>Без група за треньори (на ниво клуб)</option>
                    {targets.map((group) => (
                      <option key={group.id} value={group.id}>{group.name}</option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="amp-btn amp-btn--primary amp-btn--compact"
                  disabled={Boolean(movingId)}
                  onClick={() => void move(trainingGroup)}
                >
                  {movingId === trainingGroup.id ? "Преместване…" : "Премести"}
                </button>
              </div>
            );
          })}
        </>
      )}
      {error && <p className="amp-confirm-error" role="alert" style={{ margin: 0 }}>{error}</p>}
    </section>
  );
}
