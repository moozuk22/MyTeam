"use client";

import { useState } from "react";
import { isMatchEventType, matchEventTypeLabel } from "@/lib/matchEventType";
import eventStyles from "@/app/admin/members/_components/Schedule2.module.css";
import tabStyles from "@/components/MemberScheduleTabs.module.css";
import { MemberTrainingMatchDetails } from "./MemberTrainingMatchDetails";
import { MemberLegacyTrainingAttendance } from "./MemberLegacyTrainingAttendance";

import MemberTrainingSessions from "@/components/MemberTrainingSessions";

import { XIcon } from "./MemberIcons";
import type { MemberTrainingDialogProps } from "./MemberTrainingDialog";
export type MemberTrainingDayDialogProps = Pick<
  MemberTrainingDialogProps,
  | "trainingAttendancePopupOpen"
  | "trainingDetailsItem"
  | "setTrainingAttendancePopupOpen"
  | "trainingDetailsMatches"
  | "trainingDayPopupTab"
  | "setTrainingDayPopupTab"
  | "normalizedCardCode"
  | "fetchTrainingDays"
  | "isTrainingCreditBasedPayment"
  | "member"
  | "registerError"
  | "registerSavingEventId"
  | "setRegisterSavingEventId"
  | "setRegisterError"
  | "setTrainingOptOutReasonCode"
  | "setTrainingOptOutReasonText"
  | "setTrainingConfirmSession"
  | "setTrainingConfirmAction"
  | "setTrainingConfirmModalOpen"
  | "trainingSavingDate"
  | "fetchMemberMatches"
>;
export function MemberTrainingDayDialog({
  trainingAttendancePopupOpen,
  trainingDetailsItem,
  setTrainingAttendancePopupOpen,
  trainingDetailsMatches,
  trainingDayPopupTab,
  setTrainingDayPopupTab,
  normalizedCardCode,
  fetchTrainingDays,
  isTrainingCreditBasedPayment,
  member,
  registerError,
  registerSavingEventId,
  setRegisterSavingEventId,
  setRegisterError,
  setTrainingOptOutReasonCode,
  setTrainingOptOutReasonText,
  setTrainingConfirmSession,
  setTrainingConfirmAction,
  setTrainingConfirmModalOpen,
  trainingSavingDate,
  fetchMemberMatches,
}: MemberTrainingDayDialogProps) {
  const [selection, setSelection] = useState<{date:string;kind:string;index:number} | null>(null);
  const kind = selection && selection.date === trainingDetailsItem?.date ? selection.kind : trainingDayPopupTab;
  const index = selection && selection.date === trainingDetailsItem?.date ? selection.index : 0;
  const sessions = trainingDetailsItem?.sessions ?? [];
  const activeSessionIndex = index < sessions.length ? index : 0;
  const activeMatch = trainingDetailsMatches[index] ?? trainingDetailsMatches[0];
  const choose = (nextKind: "training" | "match", nextIndex:number) => {
    setSelection({date:trainingDetailsItem!.date,kind:nextKind,index:nextIndex});
    setTrainingDayPopupTab(nextKind);
  };
  return (
    <>
      {trainingAttendancePopupOpen && trainingDetailsItem && (
        <div
          className="pm-overlay"
          onClick={(e) => {
            e.stopPropagation();
            setTrainingAttendancePopupOpen(false);
          }}
        >
          <div
            className="pm-modal member-training-attendance-popup"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Затвори"
              className="pm-close"
              onClick={() => setTrainingAttendancePopupOpen(false)}
            >
              <XIcon size={16} />
            </button>
            <div className="pm-header">
              <h2 className="pm-title">
                {trainingDetailsMatches.length > 0
                  ? "Детайли за деня"
                  : "Присъствие"}
              </h2>
            </div>
            <div className="pm-divider" />
            {sessions.length + trainingDetailsMatches.length > 1 && (
              <nav className={tabStyles.tabs} aria-label="Събития за деня">
                {sessions.map((session, sessionIndex) => <button key={session.id ?? session.scopeKey ?? sessionIndex} type="button"
                  className={`${tabStyles.tab} ${eventStyles.eventTab}`} data-event-type="training"
                  aria-pressed={kind === "training" && activeSessionIndex === sessionIndex} onClick={() => choose("training",sessionIndex)}>
                  <span className={tabStyles.type}>Тренировка</span><strong>{session.trainingTime || "—"}</strong><span className={tabStyles.label}>{session.groupName || "Тренировка"}</span>
                </button>)}
                {trainingDetailsMatches.map((match, matchIndex) => <button key={match.id} type="button"
                  className={`${tabStyles.tab} ${eventStyles.eventTab}`} data-event-type={isMatchEventType(match.eventType) ? match.eventType : "match"}
                  data-match-venue={(!match.eventType || match.eventType === "match") ? (match.isHome ? "home" : "away") : undefined} aria-pressed={kind === "match" && activeMatch?.id === match.id} onClick={() => choose("match",matchIndex)}>
                  <span className={tabStyles.type}>{matchEventTypeLabel(match.eventType)}</span><strong>{match.matchTime || "—"}</strong><span className={tabStyles.label}>{match.opponent || matchEventTypeLabel(match.eventType)}</span>
                </button>)}
              </nav>
            )}
            {kind === "training" ? (
              (trainingDetailsItem.sessions.length > 1 || trainingDetailsItem.sessions.some((s) => s.id)) ? (
                <MemberTrainingSessions
                  key={trainingDetailsItem.date}
                  date={trainingDetailsItem.date}
                  sessions={trainingDetailsItem.sessions}
                  visibleSessionIndex={activeSessionIndex}
                  cardCode={normalizedCardCode}
                  onUpdated={fetchTrainingDays}
                  attendanceEnabled={!isTrainingCreditBasedPayment}
                />
              ) : (
                <MemberLegacyTrainingAttendance
                  trainingDetailsItem={trainingDetailsItem}
                  member={member}
                  registerError={registerError}
                  registerSavingEventId={registerSavingEventId}
                  setRegisterSavingEventId={setRegisterSavingEventId}
                  setRegisterError={setRegisterError}
                  normalizedCardCode={normalizedCardCode}
                  fetchTrainingDays={fetchTrainingDays}
                  isTrainingCreditBasedPayment={isTrainingCreditBasedPayment}
                  setTrainingOptOutReasonCode={setTrainingOptOutReasonCode}
                  setTrainingOptOutReasonText={setTrainingOptOutReasonText}
                  setTrainingConfirmSession={setTrainingConfirmSession}
                  setTrainingConfirmAction={setTrainingConfirmAction}
                  setTrainingConfirmModalOpen={setTrainingConfirmModalOpen}
                  trainingSavingDate={trainingSavingDate}
                />
              )
            ) : (
              <MemberTrainingMatchDetails
                trainingDetailsMatches={activeMatch ? [activeMatch] : []}
                normalizedCardCode={normalizedCardCode}
                fetchMemberMatches={fetchMemberMatches}
              />
            )}
          </div>
        </div>
      )}{" "}
    </>
  );
}
