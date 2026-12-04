"use client";
import eventStyles from "@/app/admin/members/_components/Schedule2.module.css";
import tabStyles from "./MemberScheduleTabs.module.css";
import CompetitionRegistrationControl from "@/components/CompetitionRegistrationControl";
import MemberMatchExtraDetails from "@/components/MemberMatchExtraDetails";

import { X as XIcon } from "lucide-react";
import { isMatchEventType, matchEventTypeLabel } from "@/lib/matchEventType";
import MatchAttendanceControl from "@/components/MatchAttendanceControl";

export interface MemberMatchDetails {
  maxSpots?: number | null;
  isRegistered?: boolean;
  isConfirmed?: boolean;
  waitlistPosition?: number | null;
  spotsRemaining?: number;
  description?: string;
  category?: string | null;
  eventType?: string;
  attendanceEnabled: boolean;
  present: boolean;
  reasonCode: string | null;
  reasonText: string | null;
  id: string;
  opponent: string;
  location: string;
  matchDate: string;
  matchTime: string;
  isHome: boolean;
  durationMinutes: number | null;
  teamGroups: number[];
}

type Props = {
  match: MemberMatchDetails;
  matches: MemberMatchDetails[];
  cardCode: string;
  onSelect: (match: MemberMatchDetails) => void;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
};

export default function MemberMatchDetailsModal({ match, matches, cardCode, onSelect, onClose, onSaved }: Props) {
  return (
    <div
      className="pm-overlay"
      onClick={onClose}
    >
      <div className="pm-modal member-match-details-popup" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="pm-close" aria-label="Затвори" onClick={onClose}>
          <XIcon size={16} />
        </button>
        <div className="pm-header">
          <h2 className="pm-title">{matchEventTypeLabel(match.eventType)}</h2>
        </div>
        {matches.length > 1 && <nav className={tabStyles.tabs} aria-label="Събития за деня">
          {matches.map((item) => <button
            key={item.id}
            type="button"
            className={`${tabStyles.tab} ${eventStyles.eventTab}`}
            data-event-type={isMatchEventType(item.eventType) ? item.eventType : "match"}
            data-match-venue={(!item.eventType || item.eventType === "match") ? (item.isHome ? "home" : "away") : undefined}
            aria-pressed={item.id === match.id}
            aria-label={`${matchEventTypeLabel(item.eventType)} · ${item.matchTime} · ${item.opponent || "Без съперник"}`}
            onClick={() => onSelect(item)}
          ><span className={tabStyles.type}>{matchEventTypeLabel(item.eventType)}</span><strong>{item.matchTime}</strong><span className={tabStyles.label}>{item.opponent || "Без съперник"}</span></button>)}
        </nav>}
        <p className="match-details-date">
          {new Date(`${match.matchDate}T12:00:00.000Z`).toLocaleDateString("bg-BG", {
            weekday: "long",
            day: "2-digit",
            month: "long",
            year: "numeric",
          })}
        </p>
        <div className="match-details-body">
          <MemberMatchExtraDetails category={match.category} description={match.description} />
          <div className="match-details-row">
            <span className="match-details-label">Противник</span>
            <span className="match-details-value">{match.opponent}</span>
          </div>
          <div className="match-details-row">
            <span className="match-details-label">Час</span>
            <span className="match-details-value">{match.matchTime}</span>
          </div>
          <div className="match-details-row">
            <span className="match-details-label">Място</span>
            <span className="match-details-value">{match.location}</span>
          </div>
          <div className="match-details-row">
            <span className="match-details-label">Домакин/Гост</span>
            <span className={`match-details-badge${match.isHome ? " match-details-badge--home" : " match-details-badge--away"}`}>
              {match.isHome ? "Домакин" : "Гост"}
            </span>
          </div>
          {match.durationMinutes && (
            <div className="match-details-row">
              <span className="match-details-label">Продължителност</span>
              <span className="match-details-value">{match.durationMinutes} мин</span>
            </div>
          )}
        </div>
        {match.maxSpots != null ? <CompetitionRegistrationControl key={match.id} match={match} cardCode={cardCode} onSaved={onSaved} /> : match.attendanceEnabled && <MatchAttendanceControl key={match.id} attendance={match} endpoint={`/api/members/${cardCode}/matches/${match.id}/attendance`} onSaved={onSaved} />}
      </div>
    </div>
  );
}
