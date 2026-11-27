"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { ChatMessage, Conversation } from "@/lib/chat";
import type { PublicProfile } from "@/lib/discover";
import Avatar from "./Avatar";

type Pending = ChatMessage & { pending?: boolean; failed?: boolean };

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export default function ChatView({ profile, onBack }: { profile: PublicProfile; onBack: () => void }) {
  const [messages, setMessages] = useState<Pending[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [typing, setTyping] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/matches/${profile.id}/messages`, { cache: "no-store" })
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body?.error?.message ?? "Couldn't load messages");
        if (!cancelled) setMessages((body as Conversation).messages);
      })
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [profile.id]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, typing]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const tempId = -Date.now();
    setDraft("");
    setMessages((m) => [...m, { id: tempId, fromMe: true, body: text, sentAt: new Date().toISOString(), pending: true }]);
    try {
      const res = await fetch(`/api/matches/${profile.id}/messages`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body: text }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error?.message ?? "Couldn't send");
      const { message, reply } = body as { message: ChatMessage; reply: ChatMessage | null };
      setMessages((m) => m.map((x) => (x.id === tempId ? message : x)));
      if (reply) {
        // The reply is already saved; a short pause makes it read like a person typing.
        setTyping(true);
        await new Promise((r) => setTimeout(r, 900 + Math.min(reply.body.length * 15, 1200)));
        setTyping(false);
        setMessages((m) => [...m, reply]);
      }
    } catch {
      setMessages((m) => m.map((x) => (x.id === tempId ? { ...x, pending: false, failed: true } : x)));
    } finally {
      inputRef.current?.focus();
    }
  }

  return (
    <section className="chat" aria-label={`Chat with ${profile.name}`}>
      <header className="chat-header">
        <button className="chat-back" onClick={onBack} aria-label="Back to matches">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <Avatar className="chat-avatar" src={profile.photoUrl} name={profile.name} />
        <div>
          <p className="chat-name">{profile.name}</p>
          <p className="chat-meta">{typing ? "typing…" : profile.location}</p>
        </div>
      </header>

      <div className="chat-list" ref={listRef}>
        {loading ? (
          <p className="chat-note">Loading…</p>
        ) : error ? (
          <p className="chat-note">{error}</p>
        ) : messages.length === 0 ? (
          <div className="chat-empty">
            <p className="chat-empty-title">You matched with {profile.name}!</p>
            <p className="chat-note">You both liked each other. Say hi 👋</p>
          </div>
        ) : null}

        <AnimatePresence initial={false}>
          {messages.map((m) => (
            <motion.div
              key={m.id}
              layout="position"
              initial={{ opacity: 0, y: 8, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              className={`bubble-row ${m.fromMe ? "bubble-row-me" : ""}`}
            >
              <div className={`bubble ${m.fromMe ? "bubble-me" : "bubble-them"} ${m.pending ? "bubble-pending" : ""}`}>
                {m.body}
              </div>
              <span className="bubble-time">
                {m.failed ? "Not sent" : m.pending ? "Sending…" : timeLabel(m.sentAt)}
              </span>
            </motion.div>
          ))}
          {typing && (
            <motion.div
              key="typing"
              className="bubble-row"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              <div className="bubble bubble-them typing" aria-label={`${profile.name} is typing`}>
                <i />
                <i />
                <i />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <form className="chat-input" onSubmit={send}>
        <input
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={`Message ${profile.name}`}
          maxLength={1000}
          aria-label="Message"
          disabled={!!error}
        />
        <button type="submit" disabled={!draft.trim() || !!error} aria-label="Send">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="M4 12l16-8-6 16-2.5-6.5z" />
          </svg>
        </button>
      </form>
    </section>
  );
}
