"use client";

import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import type { Match } from "@/lib/discover";
import { CURRENT_USER } from "@/lib/seed-data";
import Avatar from "./Avatar";

interface Props {
  match: Match;
  onClose: () => void;
  onViewMatches: () => void;
  onMessage: () => void;
}

export default function MatchModal({ match, onClose, onViewMatches, onMessage }: Props) {
  const primary = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    primary.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <motion.div
      className="match-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="match-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <motion.div
        className="match-content"
        initial={{ scale: 0.8, y: 30 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 18 }}
      >
        <motion.h2
          id="match-title"
          className="match-title"
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.1, type: "spring", stiffness: 300, damping: 12 }}
        >
          It&apos;s a match!
        </motion.h2>
        <p className="match-sub">You and {match.profile.name} like each other.</p>

        <div className="match-photos">
          <motion.div
            className="match-photo"
            initial={{ x: -60, rotate: -20, opacity: 0 }}
            animate={{ x: 0, rotate: -8, opacity: 1 }}
            transition={{ delay: 0.15, type: "spring" }}
          >
            <Avatar src={CURRENT_USER.photo_url} name="You" />
          </motion.div>
          <motion.span
            className="match-heart"
            aria-hidden="true"
            initial={{ scale: 0 }}
            animate={{ scale: [0, 1.4, 1] }}
            transition={{ delay: 0.35, duration: 0.5 }}
          >
            ♥
          </motion.span>
          <motion.div
            className="match-photo match-photo-right"
            initial={{ x: 60, rotate: 20, opacity: 0 }}
            animate={{ x: 0, rotate: 8, opacity: 1 }}
            transition={{ delay: 0.15, type: "spring" }}
          >
            <Avatar src={match.profile.photoUrl} name={match.profile.name} />
          </motion.div>
        </div>

        <button ref={primary} className="btn-primary btn-wide" onClick={onMessage}>
          Send a message
        </button>
        <button className="btn-ghost btn-wide" onClick={onClose}>
          Keep swiping
        </button>
        <button className="btn-link" onClick={onViewMatches}>
          View all matches
        </button>
      </motion.div>
    </motion.div>
  );
}
