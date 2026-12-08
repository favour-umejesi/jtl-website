"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist";
import { ImagePlaceholder } from "@/components/ui/ImagePlaceholder";
import {
  IconChevronLeft,
  IconChevronRight,
  IconClose,
} from "@/components/ui/icons";

/**
 * A report's pages in a strip that runs off the right edge of the screen,
 * with page dots, ‹ › arrows and a "View PDF" link (opens the PDF in a new
 * tab). Swipe or scroll sideways to move through it; tap a page to read it
 * full screen. PDF.js and the PDF load only once the strip is near the
 * screen; until then the cover image stands in for page one.
 *
 * The strip's left edge lines up with the site's content column (Container:
 * max-w-6xl, px-6 / md:px-10), so it reads as part of the page.
 */
export function ReportPages({
  file,
  title,
  cover,
}: {
  file: string;
  title: string;
  cover?: string;
}) {
  const stripRef = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [ratio, setRatio] = useState(22 / 17); // height / width, US Letter
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [current, setCurrent] = useState(0); // index of the first page in view
  const [atEnd, setAtEnd] = useState(false);
  const [zoomPage, setZoomPage] = useState<number | null>(null);

  // Load PDF.js and the document when the strip comes near the screen.
  useEffect(() => {
    const el = stripRef.current;
    if (!el) return;
    let cancelled = false;
    let task: PDFDocumentLoadingTask | null = null;
    const io = new IntersectionObserver(
      async ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        setStatus("loading");
        try {
          const pdfjs = await import("pdfjs-dist");
          pdfjs.GlobalWorkerOptions.workerSrc = new URL(
            "pdfjs-dist/build/pdf.worker.min.mjs",
            import.meta.url,
          ).toString();
          task = pdfjs.getDocument({ url: file });
          const loaded = await task.promise;
          if (cancelled) return;
          const first = await loaded.getPage(1);
          const vp = first.getViewport({ scale: 1 });
          setRatio(vp.height / vp.width);
          setDoc(loaded);
          setStatus("ready");
        } catch {
          if (!cancelled) setStatus("error");
        }
      },
      { rootMargin: "400px" },
    );
    io.observe(el);
    return () => {
      cancelled = true;
      io.disconnect();
      void task?.destroy();
    };
  }, [file]);

  const total = doc?.numPages ?? 0;

  // Which page is at the strip's left edge (for the dots), and whether the
  // strip is scrolled to its end (to disable the › arrow).
  const onScroll = useCallback(() => {
    const el = stripRef.current;
    if (!el) return;
    const pages = Array.from(el.querySelectorAll<HTMLElement>("[data-page]"));
    const left = el.getBoundingClientRect().left + parseFloat(getComputedStyle(el).paddingLeft);
    let best = 0;
    let bestDist = Infinity;
    pages.forEach((p, i) => {
      const d = Math.abs(p.getBoundingClientRect().left - left);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    });
    setCurrent(best);
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    onScroll();
    window.addEventListener("resize", onScroll);
    return () => window.removeEventListener("resize", onScroll);
  }, [onScroll, total]);

  const scrollToPage = (index: number) => {
    const el = stripRef.current;
    const target = el?.querySelectorAll<HTMLElement>("[data-page]")[index];
    if (!el || !target) return;
    const padding = parseFloat(getComputedStyle(el).paddingLeft);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: target.offsetLeft - padding, behavior: reduce ? "auto" : "smooth" });
  };

  const ready = status === "ready";
  const arrow =
    "grid size-11 place-items-center border border-purple text-purple transition-colors hover:bg-purple hover:text-on-purple disabled:pointer-events-none disabled:opacity-30";
  const pageClass =
    "relative w-[72vw] max-w-[452px] shrink-0 snap-start bg-surface shadow-[0_8px_30px_-12px_rgba(44,1,109,0.3)] sm:w-[340px] lg:w-[452px]";

  return (
    <div className="space-y-8 md:space-y-10">
      <div
        ref={stripRef}
        onScroll={onScroll}
        onContextMenu={(e) => e.preventDefault()}
        role="region"
        aria-roledescription="carousel"
        aria-label={`${title}, ${total ? `${total} pages` : "pages"}`}
        className="flex snap-x snap-mandatory scroll-pl-6 gap-5 overflow-x-auto px-6 pb-2 [scrollbar-width:none] md:scroll-pl-10 md:gap-6 md:px-10 xl:scroll-pl-[calc((100%-72rem)/2+2.5rem)] xl:pl-[calc((100%-72rem)/2+2.5rem)] [&::-webkit-scrollbar]:hidden"
      >
        {ready
          ? Array.from({ length: total }, (_, i) => (
              <button
                key={i}
                type="button"
                data-page
                onClick={() => setZoomPage(i + 1)}
                aria-label={`Read page ${i + 1} of ${total}`}
                className={`${pageClass} cursor-zoom-in outline-none focus-visible:ring-2 focus-visible:ring-purple`}
                style={{ aspectRatio: `1 / ${ratio}` }}
              >
                <PageCanvas doc={doc} page={i + 1} />
              </button>
            ))
          : Array.from({ length: 4 }, (_, i) => (
              <div
                key={i}
                data-page
                className={`${pageClass} ${i === 0 ? "" : "bg-surface-soft"}`}
                style={{ aspectRatio: `1 / ${ratio}` }}
              >
                {i === 0 && cover && (
                  <ImagePlaceholder
                    src={cover}
                    className="absolute inset-0"
                    label={`Cover of the ${title}`}
                  />
                )}
              </div>
            ))}
      </div>

      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-6 px-6 md:px-10">
        {ready && (
          <p className="text-sm tabular-nums text-ink-soft sm:hidden" aria-live="polite">
            Page {current + 1} of {total}
          </p>
        )}
        <div
          className={`flex-wrap items-center gap-2.5 sm:flex ${ready ? "hidden" : "flex"}`}
          aria-label="Pages"
        >
          {ready &&
            Array.from({ length: total }, (_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => scrollToPage(i)}
                aria-label={`Go to page ${i + 1}`}
                aria-current={i === current ? "true" : undefined}
                className="grid size-5 place-items-center"
              >
                <span
                  className={`block size-2 rounded-full transition-colors ${
                    i === current ? "bg-purple" : "bg-dust/50 hover:bg-dust"
                  }`}
                />
              </button>
            ))}
          {status === "loading" && <span className="text-sm text-ink-soft">Loading pages…</span>}
          {status === "error" && (
            <span className="text-sm text-ink-soft">
              The pages couldn’t load. Please refresh, or use View PDF.
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-5">
          <a
            href={file}
            target="_blank"
            rel="noopener"
            className="text-sm text-ink underline decoration-1 underline-offset-4 hover:text-purple"
          >
            View PDF
          </a>
          <div className="hidden items-center gap-2 sm:flex">
            <button
              type="button"
              onClick={() => scrollToPage(current - 1)}
              disabled={!ready || current <= 0}
              aria-label="Previous page"
              className={arrow}
            >
              <IconChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              onClick={() => scrollToPage(current + 1)}
              disabled={!ready || atEnd}
              aria-label="Next page"
              className={arrow}
            >
              <IconChevronRight className="size-5" />
            </button>
          </div>
        </div>
      </div>

      {zoomPage !== null && doc && (
        <PageZoom
          doc={doc}
          title={title}
          ratio={ratio}
          page={zoomPage}
          setPage={setZoomPage}
          onClose={() => {
            scrollToPage(zoomPage - 1);
            setZoomPage(null);
          }}
        />
      )}
    </div>
  );
}

/** One page of the strip, drawn at the size its button is shown. */
function PageCanvas({ doc, page }: { doc: PDFDocumentProxy | null; page: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useRenderedPage(doc, page, width, ref);
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" />;
}

/**
 * One page full screen at a readable size, with ‹ n of N › controls, arrow
 * keys and Escape. On phones the page is about twice the screen's width and
 * can be panned.
 */
function PageZoom({
  doc,
  title,
  ratio,
  page,
  setPage,
  onClose,
}: {
  doc: PDFDocumentProxy;
  title: string;
  ratio: number;
  page: number;
  setPage: (page: number) => void;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const total = doc.numPages;
  const go = useCallback(
    (delta: number) => setPage(Math.min(Math.max(page + delta, 1), total)),
    [page, total, setPage],
  );

  useEffect(() => {
    const update = () => {
      const vw = window.innerWidth;
      setWidth(vw < 640 ? Math.round(vw * 1.9) : Math.min(vw - 48, 1000));
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  // Keys: arrows flip, Escape closes. The page behind doesn't scroll.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") go(-1);
      if (e.key === "ArrowRight") go(1);
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [go, onClose]);

  useRenderedPage(doc, page, width, canvasRef);
  const swipe = useSwipe(go);
  const btn =
    "grid size-11 place-items-center border border-on-purple text-on-purple transition-colors hover:bg-white/10 disabled:pointer-events-none disabled:opacity-30";

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${title}, page ${page} of ${total}`}
      className="fixed inset-0 z-[100] flex flex-col bg-[#140a24]"
    >
      <div className="flex items-center justify-between px-4 py-3 text-on-purple">
        <p className="truncate pr-4 text-sm font-semibold">{title}</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          autoFocus
          className="grid size-11 shrink-0 place-items-center text-on-purple hover:bg-white/10"
        >
          <IconClose className="size-6" />
        </button>
      </div>
      {/* Scrolls both ways on phones, where the page is wider than the screen. */}
      <div className="flex-1 overflow-auto overscroll-contain" {...swipe}>
        <div className="mx-auto w-fit p-4 sm:p-6">
          <canvas
            ref={canvasRef}
            onContextMenu={(e) => e.preventDefault()}
            style={{ width, aspectRatio: `1 / ${ratio}` }}
            className="block max-w-none bg-surface"
          />
        </div>
      </div>
      <div className="flex items-center justify-center gap-5 py-3" aria-live="polite">
        <button type="button" onClick={() => go(-1)} disabled={page <= 1} aria-label="Previous page" className={btn}>
          <IconChevronLeft className="size-5" />
        </button>
        <p className="min-w-16 text-center text-sm font-semibold tabular-nums text-on-purple">
          {page} <span className="font-normal text-on-purple/70">of {total}</span>
        </p>
        <button type="button" onClick={() => go(1)} disabled={page >= total} aria-label="Next page" className={btn}>
          <IconChevronRight className="size-5" />
        </button>
      </div>
    </div>,
    document.body,
  );
}

/** Horizontal swipe flips pages; vertical movement is left to scrolling. */
function useSwipe(go: (delta: number) => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: (e: React.TouchEvent) => {
      start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const s = start.current;
      start.current = null;
      if (!s) return;
      const dx = e.changedTouches[0].clientX - s.x;
      const dy = e.changedTouches[0].clientY - s.y;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
    },
  };
}

/** Draws `page` of `doc` into the canvas at `cssWidth`, sharp on retina screens. */
function useRenderedPage(
  doc: PDFDocumentProxy | null,
  page: number,
  cssWidth: number,
  canvasRef: React.RefObject<HTMLCanvasElement | null>,
) {
  useEffect(() => {
    if (!doc || !cssWidth) return;
    let cancelled = false;
    let cancelRender: (() => void) | undefined;
    (async () => {
      const p = await doc.getPage(page);
      if (cancelled) return;
      const base = p.getViewport({ scale: 1 });
      // Up to 3x so text stays sharp on phone screens (most are 3x); the
      // full-screen view caps at 2x, where pages are already drawn large.
      const dpr = Math.min(window.devicePixelRatio || 1, cssWidth > 900 ? 2 : 3);
      const viewport = p.getViewport({ scale: (cssWidth / base.width) * dpr });
      // Draw off-screen first so the old page stays up until the new one is ready.
      const off = document.createElement("canvas");
      off.width = Math.floor(viewport.width);
      off.height = Math.floor(viewport.height);
      const task = p.render({ canvas: off, viewport });
      cancelRender = () => task.cancel();
      try {
        await task.promise;
      } catch {
        return; // cancelled by a newer render
      }
      const canvas = canvasRef.current;
      if (cancelled || !canvas) return;
      canvas.width = off.width;
      canvas.height = off.height;
      canvas.getContext("2d")?.drawImage(off, 0, 0);
    })();
    return () => {
      cancelled = true;
      cancelRender?.();
    };
  }, [doc, page, cssWidth, canvasRef]);
}
