import { useEffect, useRef, useState } from "react";
import type { CarouselItem } from "../components/organisms/InfiniteCarousel/types";
import { fetchPicsumPage, PAGE_SIZE, toCarouselItem } from "../lib/picsum";

/**
 * Loads `count` Picsum photos a page (`pageSize` items, default 100) at a
 * time instead of all up front, and exposes `ensureIndicesInView` for
 * `InfiniteCarousel`'s `onIndicesInView` to call with whatever range it
 * currently has mounted.
 *
 * The carousel starts centered on index 0 with a symmetric buffer on each
 * side, so its very first DOM window always straddles both ends of the list
 * (index 0's left neighbor wraps to `count - 1`) — the first two pages that
 * must be ready are page 1 and the *last* page, not just page 1. Once those
 * are in, every other page is fetched only when a slot's `dataIndex` falls
 * in it, plus its neighbor one page further in whichever direction is being
 * approached, so a scroll reaching a page boundary almost always finds the
 * next page already cached — the same "fetch one, keep one ahead warm"
 * pattern extended to work in a loop, in both directions.
 *
 * `count` is an upper bound, not a guarantee: Picsum's real catalog can be
 * smaller (its list endpoint answers a short final page, then empty pages
 * after it — true today at 993 photos). Whichever page first comes back
 * shorter than `pageSize` narrows `effectiveCountRef` down to the real size,
 * and that page is always one of the two required above, so the correction
 * lands before the first paint rather than truncating a gallery the user is
 * already browsing. This is also why a caller-supplied `pageSize` (see
 * `/dynamic`) must stay within `MAX_PAGE_SIZE` — Picsum caps `limit`
 * server-side, so a larger request would look exactly like a short final
 * page and truncate the gallery early for the wrong reason.
 */
export function useCarouselItems(count: number, pageSize: number = PAGE_SIZE) {
  const [items, setItems] = useState<(CarouselItem | undefined)[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pagesRef = useRef<Map<number, CarouselItem[]>>(new Map());
  const inFlightRef = useRef<Set<number>>(new Set());
  const generationRef = useRef(0);
  const effectiveCountRef = useRef(count);

  function totalPages() {
    return Math.max(1, Math.ceil(effectiveCountRef.current / pageSize));
  }

  function requiredInitialPages() {
    const tp = totalPages();
    return tp > 1 ? [1, tp] : [1];
  }

  function applyPage(page: number, mapped: CarouselItem[]) {
    const start = (page - 1) * pageSize;
    if (mapped.length < pageSize) {
      const discovered = start + mapped.length;
      if (discovered < effectiveCountRef.current)
        effectiveCountRef.current = discovered;
    }
    setItems((prev) => {
      const size = effectiveCountRef.current;
      if (prev === null) {
        if (!requiredInitialPages().every((p) => pagesRef.current.has(p))) {
          return prev; // still waiting on the other page the initial window needs
        }
        const next = new Array<CarouselItem | undefined>(size).fill(undefined);
        // Seed every page fetched so far, not just the required ones: the
        // neighbor prefetches fired alongside them (see `ensureIndicesInView`)
        // can resolve first, and their data would otherwise sit in `pagesRef`
        // but never make it into `items` — nothing re-applies an
        // already-cached page once its own `loadPage` call has completed.
        for (const [p, data] of pagesRef.current) {
          const s = (p - 1) * pageSize;
          for (let i = 0; i < data.length && s + i < size; i++)
            next[s + i] = data[i];
        }
        return next;
      }
      const next = prev.length === size ? prev.slice() : prev.slice(0, size);
      for (let i = 0; i < mapped.length && start + i < size; i++)
        next[start + i] = mapped[i];
      return next;
    });
  }

  function loadPage(page: number) {
    if (page < 1 || page > totalPages()) return;
    if (pagesRef.current.has(page) || inFlightRef.current.has(page)) return;
    const generation = generationRef.current;
    inFlightRef.current.add(page);
    fetchPicsumPage(page, pageSize)
      .then((photos) => {
        if (generationRef.current !== generation) return;
        const mapped = photos.map(toCarouselItem);
        pagesRef.current.set(page, mapped);
        inFlightRef.current.delete(page);
        applyPage(page, mapped);
      })
      .catch((err: unknown) => {
        if (generationRef.current !== generation) return;
        inFlightRef.current.delete(page);
        // A background page failing just leaves that range unloaded — it'll
        // retry next time something needs it. Only a required page failing
        // means the carousel can never show anything, which is fatal.
        if (requiredInitialPages().includes(page)) {
          setError(
            err instanceof Error ? err.message : "Failed to load images",
          );
        }
      });
  }

  function ensureIndicesInView(indices: number[]) {
    const tp = totalPages();
    const pageOf = (i: number) => Math.floor(i / pageSize) + 1;
    const wrapPage = (p: number) => ((p - 1 + tp) % tp) + 1;
    const touched = new Set(indices.map(pageOf));
    for (const page of touched) {
      loadPage(page);
      loadPage(wrapPage(page + 1));
      loadPage(wrapPage(page - 1));
    }
  }

  useEffect(() => {
    generationRef.current += 1;
    pagesRef.current = new Map();
    inFlightRef.current = new Set();
    effectiveCountRef.current = count;
    setItems(null);
    setError(null);
    ensureIndicesInView([0, count - 1]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, pageSize]);

  return { items, error, ensureIndicesInView };
}
