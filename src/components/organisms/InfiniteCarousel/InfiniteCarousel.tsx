import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CarouselItem, InfiniteCarouselProps, Slot } from "./types";
import "./InfiniteCarousel.css";

const DEFAULT_GAP = 16;
const DEFAULT_OVERSCAN = 6;
const DEFAULT_ASPECT_RATIO = 1;
const MAX_OVERSCAN = 40;
const RECYCLE_CHUNK = 1;

// Decides which index to use when wrapping around a circular list of given length.
// Example: wrapIndex(-1, 5) === 4, wrapIndex(5, 5) === 0, wrapIndex(6, 5) === 1.
function wrapIndex(index: number, length: number) {
  return ((index % length) + length) % length;
}

function getAverageItemWidth(
  items: (CarouselItem | undefined)[],
  height: number,
) {
  if (items.length === 0) return height;
  const size = Math.min(items.length, 50);
  const step = Math.max(1, Math.floor(items.length / size));
  let total = 0;
  let count = 0;
  for (let i = 0; i < items.length; i += step) {
    const item = items[i];
    const ratio =
      item?.width && item?.height
        ? item.width / item.height
        : DEFAULT_ASPECT_RATIO;
    total += height * ratio;
    count++;
  }
  return count > 0 ? total / count : height;
}

// Decides how many extra slots to render beyond the visible viewport,
// based on the average item width and the viewport width.
// This helps ensure that there are enough items rendered
// to cover fast scrolling without leaving empty space.
function getOverscan(
  minOverscan: number,
  items: (CarouselItem | undefined)[],
  height: number,
  viewportWidth: number,
) {
  if (items.length === 0) return minOverscan;
  const avgItemWidth = getAverageItemWidth(items, height) + DEFAULT_GAP;
  const neededItems = Math.ceil((viewportWidth * DEFAULT_OVERSCAN) / avgItemWidth);
  // divide by 2 because we want overscan on both sides of the viewport
  const neededOverscan = Math.ceil(neededItems / 2);
  return Math.min(MAX_OVERSCAN, Math.max(minOverscan, neededOverscan));
}

// properties className, onItemClick, onIndicesInView are optional and can be undefined
// they are there to allow the user to customize the carousel, 
// but they are not required for it to function. After all interview task says "Be reusable"
export function InfiniteCarousel({
  items,
  height,
  gap = DEFAULT_GAP,
  className,
  onItemClick,
  onIndicesInView,
}: InfiniteCarouselProps) {
  const count = items.length;
  const trackRef = useRef<HTMLDivElement>(null);
  // unique id per slot, used as the React key so recycled slots don't remount their <img>.
  const nextSlotId = useRef(0);

  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window === "undefined" ? 1024 : window.innerWidth,
  );
  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const overscan = useMemo(
    () => getOverscan(DEFAULT_OVERSCAN, items, height, viewportWidth),
    [items, height, viewportWidth],
  );

  const getItemWidth = (dataIndex: number) => {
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
    dataIndex: wrapIndex(dataIndex, count),
  });

  // Here we build the initial slots to render. We create a number of slots equal to (overscan * 2 + 1),
  // which means we have enough slots to cover the visible area plus the overscan on both sides.
  // so if overscan is 6, we will have 13 slots in total (6 on the left, 1 in the center, and 6 on the right).
  const buildInitialSlots = () =>
    count === 0
      ? []
      : Array.from({ length: overscan * 2 + 1 }, (_, i) =>
          makeSlot(i - overscan),
        );
  const [slots, setSlots] = useState<Slot[]>(buildInitialSlots);

  const countRef = useRef(count);
  const maxOverscanSeenRef = useRef(overscan);

  // Reset
  useEffect(() => {
    if (countRef.current !== count || overscan > maxOverscanSeenRef.current) {
      countRef.current = count;
      maxOverscanSeenRef.current = overscan;
      nextSlotId.current = 0;
      hasCenteredRef.current = false;
      setSlots(buildInitialSlots());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, overscan]);

  // pixels to add to scrollLeft once the slots below finish updating, so recycling stays invisible.
  const pendingScrollDelta = useRef(0);
  const isRecyclingRef = useRef(false);

  // moves one slot from the start to the end, so the DOM never grows past overscan * 2 + 1.
  function recycleToEnd() {
    if (slots.length === 0) return;
    const nextDataIndex = wrapIndex(
      slots[slots.length - 1].dataIndex + 1,
      count,
    );
    // don't recycle past data that hasn't loaded yet — would show a blank slot.
    if (!isLoaded(nextDataIndex)) return;
    isRecyclingRef.current = true;
    setSlots((prev) => {
      if (prev.length === 0) return prev;
      const chunk = Math.min(RECYCLE_CHUNK, prev.length);
      const removed = prev.slice(0, chunk);
      const kept = prev.slice(chunk);
      const lastIndex = prev[prev.length - 1].dataIndex;
      const added = Array.from({ length: chunk }, (_, i) =>
        makeSlot(lastIndex + i + 1),
      );
      // slots removed from the start shift content left, so scrollLeft needs to shrink to match.
      const removedWidth = removed.reduce(
        (sum, s) => sum + getItemWidth(s.dataIndex) + gap,
        0,
      );
      pendingScrollDelta.current -= removedWidth;
      return [...kept, ...added];
    });
  }

  // moves one slot from the end to the start, so the DOM never grows past overscan * 2 + 1.
  function recycleToStart() {
    if (slots.length === 0) return;
    const prevDataIndex = wrapIndex(slots[0].dataIndex - 1, count);
    if (!isLoaded(prevDataIndex)) return;
    isRecyclingRef.current = true;
    setSlots((prev) => {
      if (prev.length === 0) return prev;
      const chunk = Math.min(RECYCLE_CHUNK, prev.length);
      const kept = prev.slice(0, prev.length - chunk);
      const firstIndex = prev[0].dataIndex;
      const added = Array.from({ length: chunk }, (_, i) =>
        makeSlot(firstIndex - chunk + i),
      );
      // slots added to the start shift content right, so scrollLeft needs to grow to match.
      const addedWidth = added.reduce(
        (sum, s) => sum + getItemWidth(s.dataIndex) + gap,
        0,
      );
      pendingScrollDelta.current += addedWidth;
      return [...added, ...kept];
    });
  }

  // checks if we have any pending scroll delta to apply (from recycling slots) and applies it.
  // for example if we recycled a slot from the start to the end, we need to adjust the scroll
  // position so that the user doesn't notice the change.
  useLayoutEffect(() => {
    if (pendingScrollDelta.current !== 0 && trackRef.current) {
      trackRef.current.scrollLeft += pendingScrollDelta.current;
      pendingScrollDelta.current = 0;
    }
    isRecyclingRef.current = false;
  }, [slots]);

  // centers dataIndex 0 in the viewport on first render, once, so scrolling both ways feels natural.
  const hasCenteredRef = useRef(false);
  useLayoutEffect(() => {
    if (hasCenteredRef.current || !trackRef.current || slots.length === 0)
      return;
    hasCenteredRef.current = true;
    const track = trackRef.current;
    // sum the widths of the slots before the center one, to find its offset from the left edge.
    let offset = 0;
    for (let i = 0; i < overscan && i < slots.length; i++) {
      offset += getItemWidth(slots[i].dataIndex) + gap;
    }
    const centerSlot = slots[Math.min(overscan, slots.length - 1)];
    const centerWidth = getItemWidth(centerSlot.dataIndex);
    track.scrollLeft = offset - (track.clientWidth - centerWidth) / 2;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slots.length > 0]);

  // recycleToStart/End close over slots, but the listeners below only attach once ([] deps) —
  // refs keep them from calling a stale version.
  const recycleToStartRef = useRef(recycleToStart);
  const recycleToEndRef = useRef(recycleToEnd);
  recycleToStartRef.current = recycleToStart;
  recycleToEndRef.current = recycleToEnd;

  // reports the currently rendered dataIndexes up to useCarouselItems, so it knows which pages to load.
  const onIndicesInViewRef = useRef(onIndicesInView);
  onIndicesInViewRef.current = onIndicesInView;
  useEffect(() => {
    onIndicesInViewRef.current?.(slots.map((s) => s.dataIndex));
  }, [slots]);

  // Checks if we are close to the start or end of the track and need to recycle slots.
  const checkRecycle = () => {
    const track = trackRef.current;
    if (!track) return;
    if (isRecyclingRef.current) return;
    const threshold = track.clientWidth;
    const maxScrollLeft = track.scrollWidth - track.clientWidth;
    if (track.scrollLeft <= threshold) recycleToStartRef.current();
    else if (track.scrollLeft >= maxScrollLeft - threshold)
      recycleToEndRef.current();
  };

  // re-check the thresholds whenever new data arrives, in case we were waiting on it to recycle.
  useEffect(() => {
    checkRecycle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  // wheel scroll is vertical by default; redirect it to horizontal scrolling instead.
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

  // Drives horizontal scrolling ourselves for both mouse-drag and touch, instead of relying on
  // native scroll — native touch panning has its own momentum that fights our scrollLeft writes
  // during recycling (janky/glitchy on mobile). touch-action: pan-y in the CSS stops the browser
  // from claiming horizontal touch gestures, so pointermove below gets them instead.
  // We also need to tell a real drag apart from a plain click/tap on an item — a drag should
  // scroll the carousel, a click should fire onItemClick, and they start out looking identical.
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const DRAG_THRESHOLD_PX = 3;
    let dragging = false;
    let moved = false;
    let downX = 0;
    let lastX = 0;

    // mainly used to suppress release clicks after a drag
    const suppressNextClick = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      track.removeEventListener("click", suppressNextClick, true);
    };

    // start dragging. mouse is restricted to the primary button; touch/pen have no such button.
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      dragging = true;
      moved = false;
      downX = e.clientX;
      lastX = e.clientX;
      try {
        track.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      track.classList.add("is-dragging");
    };

    // mimics native horizontal scrolling, but only for mouse drag
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const stepDx = e.clientX - lastX;
      lastX = e.clientX;
      if (!moved && Math.abs(e.clientX - downX) > DRAG_THRESHOLD_PX)
        moved = true;
      track.scrollLeft -= stepDx;
      checkRecycle();
    };

    // stop dragging, release pointer capture, and suppress the next click if we moved.
    const endDrag = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      track.classList.remove("is-dragging");
      if (track.hasPointerCapture(e.pointerId))
        track.releasePointerCapture(e.pointerId);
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

  const [activeSlotId, setActiveSlotId] = useState<number | null>(null);
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let raf = 0;

    // sets slots as active based on which one is closest to the center of the viewport.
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

    // throttles the active-slot recalculation to once per frame, since scroll fires very often.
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
