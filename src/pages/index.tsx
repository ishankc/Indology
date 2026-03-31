import type { GetStaticProps } from "next";
import Head from "next/head";
import { useRef, useState, useCallback, useEffect, useMemo } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  prepare,
  layout,
  type PreparedText,
} from "@chenglou/pretext";
import { type TimelineData, type ContentNode, type ZoomLevel } from "@/lib/types";
import { yearToScroll, scrollToYear, formatYear, DEFAULT_CONFIG } from "@/lib/time-scale";
import { LRUCache } from "@/lib/lru-cache";

const ZOOM_LABELS: Record<ZoomLevel, string> = {
  0: "Geological",
  1: "Civilizational",
  2: "Century",
  3: "Decade",
  4: "Event",
};

const ERA_ACCENT: Record<string, string> = {
  geological: "#8B7355",
  ancient: "#B8860B",
  colonial: "#4A5568",
};

const ERA_BG: Record<string, string> = {
  geological: "#f0ebe3",
  ancient: "#f5f0e8",
  colonial: "#eef1f5",
};

type Props = {
  data: TimelineData;
};

export const getStaticProps: GetStaticProps<Props> = async () => {
  const fs = await import("fs");
  const path = await import("path");

  const dataPath = path.join(process.cwd(), "public/data/z0-z1.json");

  if (!fs.existsSync(dataPath)) {
    return {
      props: {
        data: { nodes: [], meta: { title: "Indology", timeScale: [] } },
      },
    };
  }

  const raw = fs.readFileSync(dataPath, "utf-8");
  const data: TimelineData = JSON.parse(raw);
  return { props: { data } };
};

function getNodeContent(
  node: ContentNode,
  zoom: ZoomLevel,
  lazy: Record<string, string>
): string | null {
  for (let z = zoom; z >= 0; z--) {
    if (z >= 2) {
      const lazyKey = `${node.id}-z${z}`;
      if (lazy[lazyKey]) return lazy[lazyKey];
    }
    const content = node.content[z as ZoomLevel];
    if (content) return content;
  }
  return null;
}

/** Truncate HTML to ~1-2 lines for ultra-compact Z0 cards */
function truncateForZ0(html: string): string {
  // Strip citation markers and HTML wrappers
  let text = html.replace(/<sup>.*?<\/sup>/g, "");
  text = text.replace(/<[^>]+>/g, "");
  text = text.trim();

  // Find first sentence end: period/!/? followed by space or end,
  // but skip abbreviations like "c.", "BCE.", "CE."
  const abbrevs = /(?:^|\s)(?:c|vs|etc|Dr|Mr|Mrs|St|BCE|CE)\.\s*/g;
  let pos = 0;
  while (pos < text.length) {
    const dotIdx = text.indexOf(".", pos);
    if (dotIdx === -1) break;

    // Check if this dot is part of an abbreviation
    const before = text.slice(Math.max(0, dotIdx - 4), dotIdx + 1);
    if (/(?:^|\s)(?:c|vs|etc|Dr|Mr|Mrs|St)\.$/.test(before) ||
        /BCE\.$/.test(before) || /CE\.$/.test(before)) {
      pos = dotIdx + 1;
      continue;
    }

    // Real sentence end
    const sentence = text.slice(0, dotIdx + 1);
    if (sentence.length <= 150) return sentence;
    // Too long — truncate on word boundary
    const truncated = sentence.slice(0, 147);
    const lastSpace = truncated.lastIndexOf(" ");
    return (lastSpace > 80 ? truncated.slice(0, lastSpace) : truncated) + "...";
  }

  // No sentence boundary found — truncate
  if (text.length <= 120) return text;
  const truncated = text.slice(0, 117);
  const lastSpace = truncated.lastIndexOf(" ");
  return (lastSpace > 60 ? truncated.slice(0, lastSpace) : truncated) + "...";
}

/** Short year label for the ruler */
function rulerLabel(year: number): string {
  if (year <= -1e6) return `${Math.round(Math.abs(year) / 1e6)}M`;
  if (year < 0) return `${Math.abs(year)}BC`;
  return `${year}`;
}

/** Compact date for card header */
function compactDate(year: number): string {
  if (year <= -1e6) return `${Math.round(Math.abs(year) / 1e6)}M years ago`;
  if (year < 0) return `${Math.abs(year)} BCE`;
  return `${year} CE`;
}

export default function Home({ data }: Props) {
  const parentRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<ZoomLevel>(0);
  const [isZooming, setIsZooming] = useState(false);
  const [fontsLoaded, setFontsLoaded] = useState(false);
  const preparedCache = useRef<Map<string, PreparedText>>(new Map());
  const lazyCache = useRef(new LRUCache<string, string>(50));
  const [lazyContent, setLazyContent] = useState<Record<string, string>>({});
  const fetchingRef = useRef(new Set<string>());

  const nodes = data.nodes;

  // Build ruler segments grouped by era
  const rulerSegments = useMemo(() => {
    if (nodes.length === 0) return [];
    const segments: Array<{ label: string; era: string; nodeCount: number }> = [];
    let currentEra = nodes[0].era;
    let count = 0;
    let firstYear = nodes[0].start;

    for (const node of nodes) {
      if (node.era !== currentEra) {
        segments.push({ label: rulerLabel(firstYear), era: currentEra, nodeCount: count });
        currentEra = node.era;
        firstYear = node.start;
        count = 0;
      }
      count++;
    }
    segments.push({ label: rulerLabel(firstYear), era: currentEra, nodeCount: count });

    // Also add individual node ticks
    return nodes.map((n) => ({
      label: rulerLabel(n.start),
      era: n.era,
    }));
  }, [nodes]);

  // Fetch lazy content for Z2+ zoom levels
  const fetchLazyContent = useCallback(
    async (nodeId: string, era: string, z: ZoomLevel) => {
      const cacheKey = `${nodeId}-z${z}`;
      if (lazyCache.current.has(cacheKey) || fetchingRef.current.has(cacheKey)) return;

      fetchingRef.current.add(cacheKey);
      try {
        const res = await fetch(`/data/${era}/${nodeId}-z${z}.json`);
        if (!res.ok) return;
        const payload = await res.json();
        lazyCache.current.set(cacheKey, payload.content);
        setLazyContent((prev) => ({ ...prev, [cacheKey]: payload.content }));
      } catch {
        setTimeout(async () => {
          try {
            const res = await fetch(`/data/${era}/${nodeId}-z${z}.json`);
            if (!res.ok) return;
            const payload = await res.json();
            lazyCache.current.set(cacheKey, payload.content);
            setLazyContent((prev) => ({ ...prev, [cacheKey]: payload.content }));
          } catch {}
        }, 3000);
      } finally {
        fetchingRef.current.delete(cacheKey);
      }
    },
    []
  );

  useEffect(() => {
    if (zoom < 2) return;
    for (const node of nodes) {
      fetchLazyContent(node.id, node.era, zoom);
    }
  }, [zoom, nodes, fetchLazyContent]);

  // Font loading
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.fonts.ready.then(() => setFontsLoaded(true));
  }, []);

  // Zoom handler with race guard
  const handleZoom = useCallback(
    (direction: 1 | -1) => {
      if (isZooming) return;
      const next = (zoom + direction) as ZoomLevel;
      if (next < 0 || next > 4) return;

      setIsZooming(true);
      const announcement = document.getElementById("zoom-announcement");
      if (announcement) {
        announcement.textContent = `Zoom level ${next}: ${ZOOM_LABELS[next]}`;
      }
      setZoom(next);
      setTimeout(() => setIsZooming(false), 150);
    },
    [zoom, isZooming]
  );

  const setZoomDirect = useCallback(
    (level: ZoomLevel) => {
      if (isZooming || level === zoom) return;
      setIsZooming(true);
      const announcement = document.getElementById("zoom-announcement");
      if (announcement) {
        announcement.textContent = `Zoom level ${level}: ${ZOOM_LABELS[level]}`;
      }
      setZoom(level);
      setTimeout(() => setIsZooming(false), 150);
    },
    [zoom, isZooming]
  );

  // Keyboard zoom
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "=" || e.key === "+") {
        e.preventDefault();
        handleZoom(1);
      } else if (e.key === "-") {
        e.preventDefault();
        handleZoom(-1);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [handleZoom]);

  // Ctrl+scroll zoom
  useEffect(() => {
    const handler = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      handleZoom(e.deltaY > 0 ? -1 : 1);
    };
    window.addEventListener("wheel", handler, { passive: false });
    return () => window.removeEventListener("wheel", handler);
  }, [handleZoom]);

  // Hash-based deep links
  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (!hash) return;
    const parts = hash.split("/");
    const zLevel = parseInt(parts[1]?.replace("z", ""), 10) as ZoomLevel;
    if (!isNaN(zLevel) && zLevel >= 0 && zLevel <= 4) {
      setZoom(zLevel);
    }
  }, [nodes]);

  // Update hash on scroll
  const updateHash = useCallback(
    (nodeIndex: number) => {
      if (nodes[nodeIndex]) {
        const node = nodes[nodeIndex];
        window.history.replaceState(null, "", `#${node.id}/z${zoom}`);
      }
    },
    [nodes, zoom]
  );

  // Virtual scroll — estimate size based on zoom
  const virtualizer = useVirtualizer({
    count: nodes.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => {
      if (zoom === 0) return 100;
      if (zoom === 1) return 160;
      return 400;
    },
    overscan: 5,
    onChange: (instance) => {
      const items = instance.getVirtualItems();
      if (items.length > 0) {
        const middleIndex = items[Math.floor(items.length / 2)].index;
        updateHash(middleIndex);
      }
    },
  });

  const virtualItems = virtualizer.getVirtualItems();

  if (nodes.length === 0) {
    return (
      <>
        <Head><title>Indology</title></Head>
        <main
          className="flex items-center justify-center"
          style={{ height: "100vh", fontFamily: "'Literata', Georgia, serif", backgroundColor: "#faf8f5" }}
        >
          <div className="text-center" style={{ maxWidth: 480, padding: 32 }}>
            <h1 style={{ fontStyle: "italic", fontSize: 28, color: "#666", marginBottom: 16 }}>Indology</h1>
            <p style={{ color: "#666", fontSize: 16, lineHeight: 1.6 }}>
              No content yet. Run <code style={{ fontFamily: "'DM Sans', sans-serif", backgroundColor: "#f0ebe3", padding: "2px 6px", borderRadius: 4 }}>npm run content:build</code>
            </p>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <Head>
        <title>Indology — Timeline of the Indian Subcontinent</title>
        <meta name="description" content="Interactive semantic zoom timeline of the Indian subcontinent from Pangaea to Independence" />
      </Head>

      <a href="#timeline-content" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:p-2" style={{ backgroundColor: "#2563EB", color: "white" }}>
        Skip to content
      </a>
      <div id="zoom-announcement" aria-live="polite" className="sr-only" />

      <div style={{ height: "100vh", backgroundColor: "#faf8f5", display: "flex" }}>

        {/* ─── Left: Zoom slider ─── */}
        <div
          className="flex flex-col items-center justify-center"
          style={{
            width: 44,
            minWidth: 44,
            borderRight: "1px solid #e5e1db",
            gap: 6,
          }}
          role="toolbar"
          aria-label="Zoom level"
        >
          <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: 10, color: "#999", marginBottom: 2, letterSpacing: 0.5 }}>Z0</span>
          {([0, 1, 2, 3, 4] as ZoomLevel[]).map((level) => (
            <button
              key={level}
              onClick={() => setZoomDirect(level)}
              aria-label={`Zoom level ${level}: ${ZOOM_LABELS[level]}`}
              aria-pressed={zoom === level}
              style={{
                width: zoom === level ? 12 : 7,
                height: zoom === level ? 12 : 7,
                borderRadius: "50%",
                border: "none",
                backgroundColor: zoom === level ? "#2563EB" : "#d4d0c8",
                cursor: "pointer",
                transition: "all 150ms ease",
                padding: 0,
              }}
            />
          ))}
          <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: 10, color: "#999", marginTop: 2, letterSpacing: 0.5 }}>Z4</span>
        </div>

        {/* ─── Center: Timeline content ─── */}
        <div
          ref={parentRef}
          id="timeline-content"
          className="overflow-y-auto flex-1"
          style={{ position: "relative" }}
        >
          <div
            style={{
              height: virtualizer.getTotalSize(),
              position: "relative",
              maxWidth: 480,
              margin: "0 auto",
              padding: "16px 12px 64px 28px",
            }}
          >
            {/* Timeline vertical line */}
            <div
              style={{
                position: "absolute",
                left: 14,
                top: 0,
                bottom: 0,
                width: 2,
                backgroundColor: "#e5e1db",
                zIndex: 0,
              }}
            />

            {virtualItems.map((virtualItem) => {
              const node = nodes[virtualItem.index];
              const rawContent = getNodeContent(node, zoom, lazyContent);
              const accentColor = ERA_ACCENT[node.era] || "#999";
              const isCompact = zoom === 0;
              const isMid = zoom === 1;
              const isExpanded = zoom >= 2;

              // At Z0: ultra-compact first sentence only
              const content = isCompact && rawContent
                ? truncateForZ0(rawContent)
                : rawContent;

              return (
                <div
                  key={node.id}
                  className="absolute w-full"
                  style={{
                    top: virtualItem.start,
                    left: 0,
                    padding: "0 12px 0 28px",
                    opacity: isZooming ? 0.3 : 1,
                    transition: "opacity 150ms ease",
                  }}
                  ref={virtualizer.measureElement}
                  data-index={virtualItem.index}
                >
                  <div
                    style={{
                      borderLeft: `3px solid ${accentColor}`,
                      padding: isExpanded ? "14px 18px 18px" : isCompact ? "10px 14px 12px" : "12px 16px 14px",
                      marginBottom: isCompact ? 6 : 10,
                      backgroundColor: "white",
                      borderRadius: "0 6px 6px 0",
                      boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
                      position: "relative",
                      zIndex: 1,
                    }}
                  >
                    {/* Title + date */}
                    <h2 style={{ margin: 0, lineHeight: 1.35 }}>
                      <span
                        style={{
                          fontFamily: "'Literata', Georgia, serif",
                          fontSize: isExpanded ? 20 : isCompact ? 16 : 18,
                          fontWeight: 600,
                          color: "#1a1a1a",
                        }}
                      >
                        {node.title}
                      </span>
                      <span
                        style={{
                          fontFamily: "'DM Sans', sans-serif",
                          fontWeight: 400,
                          fontSize: isCompact ? 12 : 13,
                          color: "#999",
                          marginLeft: 8,
                        }}
                      >
                        — {compactDate(node.start)}
                      </span>
                    </h2>

                    {/* Content */}
                    {content && isCompact ? (
                      <p
                        style={{
                          fontFamily: "'DM Sans', sans-serif",
                          fontSize: 13,
                          lineHeight: 1.45,
                          color: "#666",
                          marginTop: 4,
                          margin: "4px 0 0 0",
                        }}
                      >
                        {content}
                        {node.citations.length > 0 && (
                          <sup>
                            <a
                              href={node.citations[0].url}
                              target="_blank"
                              rel="noopener"
                              style={{ color: "#2563EB", textDecoration: "none", marginLeft: 2, fontSize: 11 }}
                            >
                              [{virtualItem.index + 1}]
                            </a>
                          </sup>
                        )}
                      </p>
                    ) : content ? (
                      <div
                        style={{
                          fontFamily: "'Literata', Georgia, serif",
                          fontSize: isExpanded ? 16 : 15,
                          lineHeight: isExpanded ? 1.65 : 1.55,
                          color: "#1a1a1a",
                          marginTop: 8,
                        }}
                        dangerouslySetInnerHTML={{ __html: content }}
                      />
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ─── Right: Ruler ─── */}
        <div
          className="hidden sm:flex flex-col"
          role="navigation"
          aria-label="Time ruler"
          style={{
            width: 52,
            minWidth: 52,
            borderLeft: "1px solid #e5e1db",
          }}
        >
          {rulerSegments.map((tick, i) => (
            <div
              key={i}
              style={{
                flex: 1,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: ERA_BG[tick.era] || "#faf8f5",
                fontFamily: "'DM Sans', sans-serif",
                fontSize: 10,
                color: "#999",
                borderBottom: "1px solid #e5e1db",
                writingMode: "vertical-rl",
                textOrientation: "mixed",
                overflow: "hidden",
                minHeight: 0,
              }}
            >
              {tick.label}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
