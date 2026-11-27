"use client";

import { useState } from "react";

/** Round photo that falls back to the person's initial if the image fails to load. */
export default function Avatar({ src, name, className }: { src: string; name: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span className={`avatar-fallback ${className ?? ""}`} role="img" aria-label={name}>
        {name[0]}
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={className} src={src} alt={name} onError={() => setFailed(true)} />;
}
