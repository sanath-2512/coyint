"use client";

import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { animate, motion, useMotionValue, useTransform, type PanInfo } from "framer-motion";
import type { PublicProfile } from "@/lib/discover";

export type Direction = "left" | "right";

export interface SwipeCardHandle {
  /** Fly the card off screen, as if it had been dragged. */
  swipe: (dir: Direction) => Promise<void>;
}

interface Props {
  profile: PublicProfile;
  /** Called once the card has left the screen. */
  onSwiped: (dir: Direction) => void;
  /** Only the top card can be dragged. */
  active: boolean;
}

const SWIPE_DISTANCE = 110; // px dragged before a release counts as a swipe
const SWIPE_VELOCITY = 600; // px/s flick that counts as a swipe
const FLY_OUT = 640;

const SwipeCard = forwardRef<SwipeCardHandle, Props>(function SwipeCard(
  { profile, onSwiped, active },
  ref
) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-300, 0, 300], [-18, 0, 18]);
  const likeOpacity = useTransform(x, [20, SWIPE_DISTANCE], [0, 1]);
  const nopeOpacity = useTransform(x, [-SWIPE_DISTANCE, -20], [1, 0]);
  const [leaving, setLeaving] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const leavingRef = useRef(false);

  async function flyOut(dir: Direction, velocity = 0) {
    if (leavingRef.current) return;
    leavingRef.current = true;
    setLeaving(true);
    await animate(x, dir === "right" ? FLY_OUT : -FLY_OUT, {
      type: "tween",
      duration: 0.32,
      ease: "easeOut",
      velocity,
    });
    onSwiped(dir);
  }

  useImperativeHandle(ref, () => ({ swipe: (dir) => flyOut(dir) }));

  function onDragEnd(_: unknown, info: PanInfo) {
    const { offset, velocity } = info;
    if (offset.x > SWIPE_DISTANCE || velocity.x > SWIPE_VELOCITY) {
      void flyOut("right", velocity.x);
    } else if (offset.x < -SWIPE_DISTANCE || velocity.x < -SWIPE_VELOCITY) {
      void flyOut("left", velocity.x);
    } else {
      animate(x, 0, { type: "spring", stiffness: 500, damping: 30 });
    }
  }

  return (
    <motion.article
      className="card"
      style={{ x, rotate }}
      drag={active && !leaving ? "x" : false}
      dragMomentum={false}
      onDragEnd={onDragEnd}
      initial={{ scale: 0.95, opacity: 0 }}
      animate={{ scale: active ? 1 : 0.95, opacity: 1, y: active ? 0 : 12 }}
      transition={{ type: "spring", stiffness: 300, damping: 26 }}
      aria-label={`${profile.name}, ${profile.age}`}
      aria-hidden={!active}
    >
      <div className="card-photo-wrap">
        {imgFailed ? (
          <div className="card-photo card-photo-fallback" aria-hidden="true">
            {profile.name[0]}
          </div>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className="card-photo"
            src={profile.photoUrl}
            alt={`Photo of ${profile.name}`}
            draggable={false}
            onError={() => setImgFailed(true)}
          />
        )}
        <span className="card-location">
          <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
            <path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z" />
          </svg>
          {profile.location}
        </span>

        <motion.div className="stamp stamp-like" style={{ opacity: likeOpacity }}>
          LIKE
        </motion.div>
        <motion.div className="stamp stamp-nope" style={{ opacity: nopeOpacity }}>
          PASS
        </motion.div>
      </div>

      <div className="card-info">
        <h2>
          {profile.name}, <span className="card-age">{profile.age}</span>
        </h2>
        <p className="card-bio">{profile.bio}</p>
        <ul className="chips">
          {profile.interests.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      </div>
    </motion.article>
  );
});

export default SwipeCard;
