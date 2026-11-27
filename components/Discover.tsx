"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Match, PublicProfile, SwipeResult } from "@/lib/discover";
import SwipeCard, { type Direction, type SwipeCardHandle } from "./SwipeCard";
import MatchModal from "./MatchModal";
import MatchesList from "./MatchesList";
import ChatView from "./ChatView";

type View = "swipe" | "matches";
type Toast = { id: number; text: string; kind: "like" | "pass" | "error" };

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: "no-store", ...init });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(body?.error?.message ?? `Request failed (${res.status})`);
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }
  return body as T;
}

export default function Discover() {
  const [view, setView] = useState<View>("swipe");
  const [deck, setDeck] = useState<PublicProfile[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [newMatch, setNewMatch] = useState<Match | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [chatWith, setChatWith] = useState<PublicProfile | null>(null);
  const topCard = useRef<SwipeCardHandle>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const showToast = useCallback((text: string, kind: Toast["kind"]) => {
    clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), text, kind });
    toastTimer.current = setTimeout(() => setToast(null), 1400);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [feed, m] = await Promise.all([
        api<{ profiles: PublicProfile[] }>("/api/feed"),
        api<{ matches: Match[] }>("/api/matches"),
      ]);
      setDeck(feed.profiles);
      setMatches(m.matches);
    } catch (e) {
      setLoadError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Called after the card's fly-out animation. The card leaves the deck at
  // once, and the swipe is saved in the background.
  const handleSwiped = useCallback(
    async (profile: PublicProfile, dir: Direction) => {
      const action = dir === "right" ? "like" : "pass";
      setDeck((d) => d.filter((p) => p.id !== profile.id));
      showToast(action === "like" ? `You liked ${profile.name}` : `Passed on ${profile.name}`, action);
      try {
        const result = await api<SwipeResult>("/api/swipe", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ targetId: profile.id, action }),
        });
        if (result.matched && result.match) {
          const match = result.match;
          setMatches((m) => [match, ...m.filter((x) => x.profile.id !== match.profile.id)]);
          setNewMatch(match);
        }
      } catch (e) {
        // 409 means it was already saved (e.g. from another tab): keep it gone.
        if ((e as { status?: number }).status === 409) return;
        setDeck((d) => [profile, ...d.filter((p) => p.id !== profile.id)]);
        showToast("Couldn't save that swipe. Try again.", "error");
      }
    },
    [showToast]
  );

  const swipeTop = useCallback(
    (dir: Direction) => {
      if (view !== "swipe" || newMatch || chatWith || deck.length === 0) return;
      void topCard.current?.swipe(dir);
    },
    [view, newMatch, chatWith, deck.length]
  );

  // Arrow keys on desktop.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "ArrowRight") swipeTop("right");
      if (e.key === "ArrowLeft") swipeTop("left");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [swipeTop]);

  async function resetDemo() {
    await api("/api/reset", { method: "POST" });
    setView("swipe");
    await load();
  }

  const visible = deck.slice(0, 2);

  async function closeChat() {
    setChatWith(null);
    setView("matches");
    // Refresh last-message previews.
    const m = await api<{ matches: Match[] }>("/api/matches").catch(() => null);
    if (m) setMatches(m.matches);
  }

  if (chatWith) return <ChatView profile={chatWith} onBack={() => void closeChat()} />;

  return (
    <section className="discover">
      <header className="discover-header">
        <h1>Discover</h1>
        <div className="pills" role="tablist" aria-label="Discover views">
          <button
            role="tab"
            aria-selected={view === "swipe"}
            className={`pill ${view === "swipe" ? "pill-active" : ""}`}
            onClick={() => setView("swipe")}
          >
            Swipe
          </button>
          <button
            role="tab"
            aria-selected={view === "matches"}
            className={`pill ${view === "matches" ? "pill-active" : ""}`}
            onClick={() => setView("matches")}
          >
            Matches
            {matches.length > 0 && <span className="badge">{matches.length}</span>}
          </button>
        </div>
      </header>

      {view === "matches" ? (
        <MatchesList
          matches={matches}
          onDiscover={() => setView("swipe")}
          onOpen={(p) => setChatWith(p)}
        />
      ) : loading ? (
        <div className="deck">
          <div className="card card-skeleton" aria-label="Loading profiles" />
        </div>
      ) : loadError ? (
        <div className="empty">
          <p className="empty-title">Couldn&apos;t load profiles</p>
          <p className="empty-text">{loadError}</p>
          <button className="btn-primary" onClick={() => void load()}>
            Try again
          </button>
        </div>
      ) : deck.length === 0 ? (
        <div className="empty">
          <div className="empty-card">
            <div className="empty-card-head">
              <p className="empty-title">
                You&apos;re all caught up <span className="dots" aria-hidden="true"><i /><i /></span>
              </p>
            </div>
            <div className="empty-card-body">
          <p className="empty-text">
            You&apos;ve seen everyone for now. Check back later for new people.
          </p>
          {matches.length > 0 && (
            <button className="btn-primary" onClick={() => setView("matches")}>
              See your {matches.length} {matches.length === 1 ? "match" : "matches"}
            </button>
          )}
          <button className="btn-link" onClick={() => void resetDemo()}>
            Reset demo
          </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="deck">
            {[...visible].reverse().map((p) => {
              const isTop = p.id === visible[0].id;
              return (
                <SwipeCard
                  key={p.id}
                  ref={isTop ? topCard : undefined}
                  profile={p}
                  active={isTop}
                  onSwiped={(dir) => void handleSwiped(p, dir)}
                />
              );
            })}
          </div>

          <div className="actions">
            <button
              className="action action-pass"
              aria-label={`Pass on ${deck[0].name}`}
              onClick={() => swipeTop("left")}
            >
              <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
            <button
              className="action action-like"
              aria-label={`Like ${deck[0].name}`}
              onClick={() => swipeTop("right")}
            >
              <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true">
                <path d="M12 21s-7.5-4.6-9.5-9.3C1.2 8.4 3.3 4.5 7 4.5c2 0 3.5 1.1 5 3 1.5-1.9 3-3 5-3 3.7 0 5.8 3.9 4.5 7.2C19.5 16.4 12 21 12 21z" />
              </svg>
            </button>
          </div>
          <p className="hint">Drag the card, tap the buttons, or use ← →</p>
        </>
      )}

      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            className={`toast toast-${toast.kind}`}
            role="status"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
          >
            {toast.text}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {newMatch && (
          <MatchModal
            match={newMatch}
            onClose={() => setNewMatch(null)}
            onViewMatches={() => {
              setNewMatch(null);
              setView("matches");
            }}
            onMessage={() => {
              setNewMatch(null);
              setChatWith(newMatch.profile);
            }}
          />
        )}
      </AnimatePresence>
    </section>
  );
}
