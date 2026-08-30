import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CarouselItem, InfiniteCarouselProps } from "./types";
import "./InfiniteCarousel.css";

interface Slot {
  /** Stable React key for this rendered slot, independent of which image it currently holds. */
  slotId: number;
  /** Index into `items`, already wrapped into range. */
  dataIndex: number;
}

const DEFAULT_GAP = 16;
const DEFAULT_BUFFER = 6;
const DEFAULT_ASPECT_RATIO = 1;
// Upper bound on the auto-computed buffer so a pathologically wide viewport
// combined with narrow items can't balloon the DOM window without limit.
const MAX_AUTO_BUFFER = 40;
// Deliberately NOT derived from bufferSize (e.g. bufferSize / 2): a single
// recycle's scrollLeft compensation is sized by whichever specific items get
// swapped, and Picsum-style datasets have widely varying aspect ratios, so a
// larger chunk means a larger worst-case single jump. If that jump is bigger
// than the "safe zone" checkRecycle relies on, it can overshoot clear past
// the middle and into the *opposite* edge's trigger zone — which recycles
// back, overshoots again, and ping-pongs forever. Keeping the chunk small and
// constant, independent of how big bufferSize scales for wide viewports,
// keeps the worst case bounded (one item's worth) instead of scaling up
// right along with the buffer that was supposed to guarantee headroom.
const RECYCLE_CHUNK = 1;

const RESPONSIVE_BREAKPOINTS: [minWidth: number, height: number][] = [
  [0, 220],
  [640, 300],
  [1024, 420],
];

function getResponsiveHeight() {
  if (typeof window === "undefined")
    return RESPONSIVE_BREAKPOINTS[RESPONSIVE_BREAKPOINTS.length - 1][1];
  const w = window.innerWidth;
  let h = RESPONSIVE_BREAKPOINTS[0][1];
  for (const [minWidth, height] of RESPONSIVE_BREAKPOINTS) {
    if (w >= minWidth) h = height;
  }
  return h;
}

/** Wraps `n` into [0, m). Regular `%` returns negative results for negative `n`. */
function mod(n: number, m: number) {
  return ((n % m) + m) % m;
}

function estimateAverageItemWidth(
  items: (CarouselItem | undefined)[],
  height: number,
) {
  if (items.length === 0) return height;
  const sampleSize = Math.min(items.length, 50);
  const step = Math.max(1, Math.floor(items.length / sampleSize));
  let total = 0;
  let n = 0;
  for (let i = 0; i < items.length; i += step) {
    const item = items[i];
    const ratio =
      item?.width && item?.height
        ? item.width / item.height
        : DEFAULT_ASPECT_RATIO;
    total += height * ratio;
    n++;
  }
  return n > 0 ? total / n : height;
}

/**
 * `checkRecycle` reserves one viewport-width of buffer on each side before
 * recycling, so the *total* rendered window has to be comfortably more than
 * three viewport-widths wide — otherwise the "near start" and "near end"
 * zones overlap, and the carousel oscillates: recycling toward the end
 * immediately reads as "near the start" too, recycles back, and repeats,
 * forever, from a single small scroll. `bufferSize` is a fixed item count,
 * so a caller-supplied default can be too small once the carousel spans the
 * full page width with short (and therefore narrow) items. This raises it —
 * never lowers a caller's explicit choice — to whatever the viewport
 * actually needs. The multiplier (6x, not just-over-3x) is deliberately
 * generous: it's sized on the *average* item width, but any single recycle
 * moves specific items whose width can vary a lot from that average, and the
 * gap between "average" and "just barely enough" is exactly what let a
 * single recycle overshoot past the middle and into the opposite edge's
 * trigger zone in practice.
 */
function computeSafeBufferSize(
  minBufferSize: number,
  items: (CarouselItem | undefined)[],
  height: number,
  viewportWidth: number,
) {
  if (items.length === 0) return minBufferSize;
  const avgItemWidth = estimateAverageItemWidth(items, height) + DEFAULT_GAP;
  const neededTotalItems = Math.ceil((viewportWidth * 6) / avgItemWidth);
  const neededHalf = Math.ceil(neededTotalItems / 2);
  return Math.min(MAX_AUTO_BUFFER, Math.max(minBufferSize, neededHalf));
}

/**
 * Infinite, scroll-only image carousel.
 *
 * Only ~2*bufferSize+1 DOM nodes ever exist, regardless of how many items are
 * passed in: as the user scrolls past an edge, we recycle slots from the far
 * side into new positions (via `dataIndex` modulo `items.length`) rather than
 * rendering the whole list or teleporting scrollLeft back to a "start" frame.
 * That's what makes the loop actually infinite instead of just "long".
 */
export function InfiniteCarousel({
  items,
  height: heightProp,
  gap = DEFAULT_GAP,
  className,
  onItemClick,
  onIndicesInView,
}: InfiniteCarouselProps) {
  const count = items.length;
  const trackRef = useRef<HTMLDivElement>(null);
  const nextSlotId = useRef(0);

  const [autoHeight, setAutoHeight] = useState(
    () => heightProp ?? getResponsiveHeight(),
  );

  useEffect(() => {
    if (heightProp != null) return;
    const onResize = () => setAutoHeight(getResponsiveHeight());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [heightProp]);
  const height = heightProp ?? autoHeight;

  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window === "undefined" ? 1024 : window.innerWidth,
  );
  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const bufferSize = useMemo(
    () => computeSafeBufferSize(DEFAULT_BUFFER, items, height, viewportWidth),
    [items, height, viewportWidth],
  );

  const itemWidthOf = (dataIndex: number) => {
    const item = items[dataIndex];
    const ratio =
      item?.width && item?.height
        ? item.width / item.height
        : DEFAULT_ASPECT_RATIO;
    return height * ratio;
  };

  const isLoaded = (dataIndex: number) => items[dataIndex] !== undefined;

  const makeSlot = (dataIndex: number): Slot => ({
    slotId: nextSlotId.current++,
    dataIndex: mod(dataIndex, count),
  });

  const buildInitialSlots = () =>
    count === 0
      ? []
      : Array.from({ length: bufferSize * 2 + 1 }, (_, i) =>
          makeSlot(i - bufferSize),
        );

  const [slots, setSlots] = useState<Slot[]>(buildInitialSlots);

  // Rebuild the window from scratch if the dataset changes (e.g. a different
  // gallery), or if bufferSize grows (e.g. the window got wider) past what's
  // currently rendered — never on a shrink, so an existing, correctly-sized
  // window isn't needlessly reset just because it's larger than the new
  // minimum.
  const countRef = useRef(count);
  const maxBufferSizeSeenRef = useRef(bufferSize);
  useEffect(() => {
    if (
      countRef.current !== count ||
      bufferSize > maxBufferSizeSeenRef.current
    ) {
      countRef.current = count;
      maxBufferSizeSeenRef.current = bufferSize;
      nextSlotId.current = 0;
      didInitRef.current = false;
      setSlots(buildInitialSlots());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, bufferSize]);

  const pendingScrollDelta = useRef(0);
  // Set synchronously the instant a recycle is requested — unlike
  // pendingScrollDelta, which is only written later, inside the setSlots
  // updater, whenever React gets around to actually calling it.
  const recyclePendingRef = useRef(false);

  // A caller backing `items` with paged/on-demand data (see `onIndicesInView`
  // below) may not have the next item's width/height yet. Recycling into it
  // anyway would mount a slot with unknown dimensions — exactly what this
  // carousel's scroll-compensation math assumes never happens (see README).
  // Bailing out here just leaves the window as-is; `checkRecycle` re-runs on
  // the next scroll input, and the effect below re-runs it once the data
  // actually lands, so a stalled recycle resumes on its own.
  function recycleToEnd() {
    if (slots.length === 0) return;
    const nextDataIndex = mod(slots[slots.length - 1].dataIndex + 1, count);
    if (!isLoaded(nextDataIndex)) return;
    recyclePendingRef.current = true;
    setSlots((prev) => {
      if (prev.length === 0) return prev;
      const chunk = Math.min(RECYCLE_CHUNK, prev.length);
      const removed = prev.slice(0, chunk);
      const kept = prev.slice(chunk);
      const lastIndex = prev[prev.length - 1].dataIndex;
      const added = Array.from({ length: chunk }, (_, i) =>
        makeSlot(lastIndex + i + 1),
      );
      const removedWidth = removed.reduce(
        (sum, s) => sum + itemWidthOf(s.dataIndex) + gap,
        0,
      );
      pendingScrollDelta.current -= removedWidth;
      return [...kept, ...added];
    });
  }

  function recycleToStart() {
    if (slots.length === 0) return;
    const prevDataIndex = mod(slots[0].dataIndex - 1, count);
    if (!isLoaded(prevDataIndex)) return;
    recyclePendingRef.current = true;
    setSlots((prev) => {
      if (prev.length === 0) return prev;
      const chunk = Math.min(RECYCLE_CHUNK, prev.length);
      const kept = prev.slice(0, prev.length - chunk);
      const firstIndex = prev[0].dataIndex;
      const added = Array.from({ length: chunk }, (_, i) =>
        makeSlot(firstIndex - chunk + i),
      );
      const addedWidth = added.reduce(
        (sum, s) => sum + itemWidthOf(s.dataIndex) + gap,
        0,
      );
      pendingScrollDelta.current += addedWidth;
      return [...added, ...kept];
    });
  }

  // Recycling changes what's in the DOM without the user having asked to move,
  // so we must correct scrollLeft in the same paint frame or it visibly jumps.
  useLayoutEffect(() => {
    if (pendingScrollDelta.current !== 0 && trackRef.current) {
      trackRef.current.scrollLeft += pendingScrollDelta.current;
      pendingScrollDelta.current = 0;
    }
    recyclePendingRef.current = false;
  }, [slots]);

  // Land on the "first" logical item, centered, before the first paint.
  const didInitRef = useRef(false);
  useLayoutEffect(() => {
    if (didInitRef.current || !trackRef.current || slots.length === 0) return;
    didInitRef.current = true;
    const track = trackRef.current;
    let offset = 0;
    for (let i = 0; i < bufferSize && i < slots.length; i++) {
      offset += itemWidthOf(slots[i].dataIndex) + gap;
    }
    const centerSlot = slots[Math.min(bufferSize, slots.length - 1)];
    const centerWidth = itemWidthOf(centerSlot.dataIndex);
    track.scrollLeft = offset - (track.clientWidth - centerWidth) / 2;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slots.length > 0]);

  // Keep the latest recycle closures behind refs so listeners set up once
  // ([] deps, below) can still always call the current version.
  const recycleToStartRef = useRef(recycleToStart);
  const recycleToEndRef = useRef(recycleToEnd);
  recycleToStartRef.current = recycleToStart;
  recycleToEndRef.current = recycleToEnd;

  // Tell the caller which indices are mounted now, on every slot change —
  // covers both the initial window and every recycle — so data backed by
  // pages or on-demand fetches (see `items`' doc) knows what to have ready.
  const onIndicesInViewRef = useRef(onIndicesInView);
  onIndicesInViewRef.current = onIndicesInView;
  useEffect(() => {
    onIndicesInViewRef.current?.(slots.map((s) => s.dataIndex));
  }, [slots]);

  // Only reads refs, so it's safe to close over from any effect below
  // regardless of which render that effect's closure was created in.
  const checkRecycle = () => {
    const track = trackRef.current;
    if (!track) return;
    // A queued recycle's scrollLeft compensation only lands later, in the
    // useLayoutEffect above, once React actually commits the new slots.
    // High-frequency events (pointermove during a drag can fire many times
    // per frame) would otherwise all read the same stale, still-near-the-edge
    // scrollLeft in the meantime and each queue another recycle — they'd all
    // get batched into one render, so the index would still end up correct,
    // but a dozen recycles' worth of compensation would then land in a single
    // jump instead of one smooth step, which is exactly the "glitch" this
    // guard prevents: skip re-checking until the previous one has committed.
    if (recyclePendingRef.current) return;
    // Keep at least one viewport's worth of buffered content ahead in
    // whichever direction the user is scrolling, so recycling always
    // finishes well before scrollLeft could reach its real min/max.
    const threshold = track.clientWidth;
    const maxScrollLeft = track.scrollWidth - track.clientWidth;
    if (track.scrollLeft <= threshold) recycleToStartRef.current();
    else if (track.scrollLeft >= maxScrollLeft - threshold)
      recycleToEndRef.current();
  };

  // A recycle that bailed out earlier because the next item's data wasn't
  // loaded yet only gets re-attempted by a later scroll input. If the user
  // stopped scrolling right at that edge, nothing would ever retry it — so
  // re-check whenever `items` changes too, letting a stalled recycle resume
  // as soon as the data it was waiting on lands.
  useEffect(() => {
    checkRecycle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  // A plain vertical mouse wheel is the most common desktop input; without
  // this a horizontal-only carousel is unusable to anyone without a trackpad.
  //
  // Recycling is also checked right here, synchronously, rather than only
  // from the native 'scroll' listener below: once scrollLeft is clamped at
  // the container's real edge, pushing it further doesn't actually change
  // the value, so the browser never fires another 'scroll' event — a purely
  // scroll-event-driven recycle would permanently freeze at that edge.
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        track.scrollLeft += e.deltaY;
        e.preventDefault();
      }
      checkRecycle();
    };
    track.addEventListener("wheel", onWheel, { passive: false });
    return () => track.removeEventListener("wheel", onWheel);
  }, []);

  // Click-and-drag scrolling for desktop mice (no scrollbar, no native drag-to-scroll).
  // Touch is left untouched — it already gets native momentum scrolling via overflow-x.
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const DRAG_THRESHOLD_PX = 3;
    let dragging = false;
    let moved = false;
    let downX = 0;
    let lastX = 0;

    const suppressNextClick = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      track.removeEventListener("click", suppressNextClick, true);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      dragging = true;
      moved = false;
      downX = e.clientX;
      lastX = e.clientX;
      try {
        track.setPointerCapture(e.pointerId);
      } catch {
        // Ignore: can throw if the pointer isn't (or is no longer) active.
      }
      track.classList.add("is-dragging");
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      // Applied relative to the previous move (not the pointerdown position),
      // so it stays correct even if a recycle shifted scrollLeft mid-drag.
      const stepDx = e.clientX - lastX;
      lastX = e.clientX;
      if (!moved && Math.abs(e.clientX - downX) > DRAG_THRESHOLD_PX)
        moved = true;
      track.scrollLeft -= stepDx;
      checkRecycle();
    };

    const endDrag = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      track.classList.remove("is-dragging");
      if (track.hasPointerCapture(e.pointerId))
        track.releasePointerCapture(e.pointerId);
      // A drag ends with a genuine click event; swallow just that one so it
      // doesn't fire onItemClick on whatever the pointer happens to be over.
      if (moved) track.addEventListener("click", suppressNextClick, true);
    };

    track.addEventListener("pointerdown", onPointerDown);
    track.addEventListener("pointermove", onPointerMove);
    track.addEventListener("pointerup", endDrag);
    track.addEventListener("pointercancel", endDrag);
    return () => {
      track.removeEventListener("pointerdown", onPointerDown);
      track.removeEventListener("pointermove", onPointerMove);
      track.removeEventListener("pointerup", endDrag);
      track.removeEventListener("pointercancel", endDrag);
      track.removeEventListener("click", suppressNextClick, true);
    };
  }, []);

  // Safety net for native touch/trackpad scrolling we don't otherwise touch:
  // check on every move, not only after the browser's own 'scroll' event,
  // since a scrollLeft already clamped at the edge won't fire another one.
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    track.addEventListener("touchmove", checkRecycle, { passive: true });
    return () => track.removeEventListener("touchmove", checkRecycle);
  }, []);

  // Backup 'scroll' listener — covers any native scrolling we don't already
  // hook directly (keyboard Home/End/PageUp/Down, scrollbar drag, etc.) —
  // plus tracking which slot is centered, throttled to a frame since it's
  // just styling.
  const [activeSlotId, setActiveSlotId] = useState<number | null>(null);
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let raf = 0;

    const updateActiveSlot = () => {
      const center = track.scrollLeft + track.clientWidth / 2;
      let closest: { slotId: number; dist: number } | null = null;
      for (const child of track.children as HTMLCollectionOf<HTMLElement>) {
        const idAttr = child.dataset.slotId;
        if (idAttr === undefined) continue;
        const mid = child.offsetLeft + child.offsetWidth / 2;
        const dist = Math.abs(mid - center);
        if (!closest || dist < closest.dist)
          closest = { slotId: Number(idAttr), dist };
      }
      if (closest) setActiveSlotId(closest.slotId);
    };

    const onScroll = () => {
      checkRecycle();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(updateActiveSlot);
    };

    track.addEventListener("scroll", onScroll, { passive: true });
    checkRecycle();
    updateActiveSlot();
    return () => {
      track.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  if (count === 0) {
    return <div className="infinite-carousel-empty">No images to display.</div>;
  }

  return (
    <div
      ref={trackRef}
      className={`infinite-carousel${className ? ` ${className}` : ""}`}
      style={{ height, gap }}
      role="region"
      aria-roledescription="carousel"
      aria-label="Image carousel"
      tabIndex={0}
    >
      {slots.map((slot) => {
        const item = items[slot.dataIndex];
        const ratio =
          item?.width && item?.height
            ? item.width / item.height
            : DEFAULT_ASPECT_RATIO;
        // `recycleToStart`/`recycleToEnd` only ever add a slot once its
        // item's data is loaded, so this is normally unreachable — it's here
        // because `items` allows holes (see its doc), not because one is
        // expected to render.
        if (!item) {
          return (
            <div
              key={slot.slotId}
              data-slot-id={slot.slotId}
              className="infinite-carousel__item infinite-carousel__item--loading"
              style={{ aspectRatio: String(ratio) }}
            />
          );
        }
        return (
          <div
            key={slot.slotId}
            data-slot-id={slot.slotId}
            className={`infinite-carousel__item${slot.slotId === activeSlotId ? " is-active" : ""}`}
            style={{
              aspectRatio: String(ratio),
              cursor: onItemClick ? "pointer" : undefined,
            }}
            onClick={
              onItemClick ? () => onItemClick(item, slot.dataIndex) : undefined
            }
          >
            <img
              src={item.src}
              alt={item.alt ?? ""}
              loading="lazy"
              decoding="async"
              draggable={false}
            />
          </div>
        );
      })}
    </div>
  );
}
