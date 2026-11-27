"use client";

import type { Match } from "@/lib/discover";
import Avatar from "./Avatar";

function timeAgo(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "Just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export default function MatchesList({
  matches,
  onDiscover,
}: {
  matches: Match[];
  onDiscover: () => void;
}) {
  if (matches.length === 0) {
    return (
      <div className="empty">
        <p className="empty-title">No matches yet</p>
        <p className="empty-text">
          When you and someone both like each other, they&apos;ll show up here. Nobody sees a
          like unless it&apos;s mutual.
        </p>
        <button className="btn-primary" onClick={onDiscover}>
          Start swiping
        </button>
      </div>
    );
  }

  return (
    <div className="matches">
      <p className="section-label">Your matches · {matches.length}</p>
      <ul aria-label="Your matches">
        {matches.map(({ profile, matchedAt }) => (
          <li key={profile.id} className="match-row">
            <div className="match-row-avatar">
              <Avatar className="match-row-photo" src={profile.photoUrl} name={profile.name} />
              <span className="tag">
                match<i aria-hidden="true" />
              </span>
            </div>
            <div className="match-row-text">
              <p className="match-row-name">
                {profile.name}, {profile.age}
              </p>
              <p className="match-row-meta">You both liked each other · {profile.location}</p>
            </div>
            <span className="match-row-time">{timeAgo(matchedAt)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
