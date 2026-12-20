"use client";

import type { AllDayStripLayout } from "@/lib/types";

const PREVIEW_COLORS = ["#0A84FF", "#30D158", "#FF9F0A", "#BF5AF2"] as const;

function MiniCard({ color, clipped }: { color: string; clipped?: boolean }) {
  return (
    <div
      className={`allday-layout-mini-card${clipped ? " allday-layout-mini-card--clipped" : ""}`}
      style={{ borderLeftColor: color }}
      aria-hidden
    >
      <span className="allday-layout-mini-line allday-layout-mini-line--title" />
      <span className="allday-layout-mini-line allday-layout-mini-line--sub" />
    </div>
  );
}

/** Cropped strip-only schematic for Settings layout options A / B / C. */
export function AllDayLayoutPreview({ layout }: { layout: AllDayStripLayout }) {
  if (layout === "wrap") {
    return (
      <div className="allday-layout-preview allday-layout-preview--wrap" aria-hidden>
        {PREVIEW_COLORS.map((color) => (
          <MiniCard key={color} color={color} />
        ))}
      </div>
    );
  }

  const showScrollbar = layout === "scroll_bar";

  return (
    <div
      className={`allday-layout-preview allday-layout-preview--row${
        showScrollbar ? " allday-layout-preview--scroll-bar" : " allday-layout-preview--scroll-clean"
      }`}
      aria-hidden
    >
      <div className="allday-layout-preview-track">
        {PREVIEW_COLORS.map((color, i) => (
          <MiniCard key={color} color={color} clipped={i === PREVIEW_COLORS.length - 1} />
        ))}
      </div>
      {showScrollbar ? (
        <div className="allday-layout-preview-scrollbar">
          <div className="allday-layout-preview-scrollbar-thumb" />
        </div>
      ) : null}
    </div>
  );
}
