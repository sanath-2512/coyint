"use client";

import type { Match, PublicProfile } from "@/lib/discover";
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
  onOpen,
}: {
  matches: Match[];
  onDiscover: () => void;
  onOpen: (profile: PublicProfile) => void;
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
        {matches.map(({ profile, matchedAt, lastMessage }) => (
          <li key={profile.id}>
            <button className="match-row" onClick={() => onOpen(profile)} aria-label={`Chat with ${profile.name}`}>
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
              <p className={`match-row-meta ${lastMessage && !lastMessage.fromMe ? "match-row-unread" : ""}`}>
                {lastMessage
                  ? `${lastMessage.fromMe ? "You: " : ""}${lastMessage.body}`
                  : `You both liked each other · Say hi 👋`}
              </p>
            </div>
            <span className="match-row-time">{timeAgo(lastMessage?.sentAt ?? matchedAt)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
