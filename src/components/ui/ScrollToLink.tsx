"use client";

import type { ReactNode } from "react";

/**
 * Scrolls to the element with `targetId` without adding `#id` to the URL.
 * The href stays as a fallback for when JavaScript hasn't loaded.
 * Smoothness and reduced motion follow the page's CSS scroll-behavior.
 */
export function ScrollToLink({
  targetId,
  className,
  children,
}: {
  targetId: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <a
      href={`#${targetId}`}
      className={className}
      onClick={(e) => {
        const target = document.getElementById(targetId);
        if (!target) return;
        e.preventDefault();
        target.scrollIntoView({ block: "start" });
      }}
    >
      {children}
    </a>
  );
}
