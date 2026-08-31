import { useEffect, useRef, useState } from "react";
import type { CarouselItem } from "../components/organisms/InfiniteCarousel/types";
import { fetchPicsumPage, PAGE_SIZE, toCarouselItem } from "../lib/picsum";
import { useImageSource } from "../context/ImageSourceContext";

export function useCarouselItems(count: number, pageSize: number = PAGE_SIZE) {
  const { imageSource } = useImageSource();
  const [items, setItems] = useState<(CarouselItem | undefined)[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [usingFallbackSource, setUsingFallbackSource] = useState(false);
  const loadedPages = useRef<Map<number, CarouselItem[]>>(new Map());
  const pagesLoading = useRef<Set<number>>(new Set());
  const requestId = useRef(0);
  const totalCount = useRef(count);

  function pageCount() {
    return Math.max(1, Math.ceil(totalCount.current / pageSize));
  }

  // Decides which pages are mandatory in order to show the carousel. The first page is always mandatory,
  // and the last page is also mandatory if there are more than one page.
  // The last page is mandatory because the first item of the first page is in the center of the carousel,
  // and the last item of the last page is also in the center of the carousel. If we don't load the last page,
  // the user will see a blank space in the carousel when they scroll to the end.
  // only one page count is 1, we need to load the first page only, because the first page is always mandatory.
  // If we don't load the first page, the user will see a blank space in the carousel when they scroll to the beginning.
  function getMandatoryPages() {
    const lastPage = pageCount();
    return lastPage > 1 ? [1, lastPage] : [1];
  }

  function addPageToItems(page: number, photos: CarouselItem[]) {
    const start = (page - 1) * pageSize;

    // for cases when the expected total count is greater than the actual count that the API returns,
    // we need to update the total count to the actual count, so that we don't have empty items in the carousel.
    if (photos.length < pageSize) {
      const realCount = start + photos.length;
      if (realCount < totalCount.current) totalCount.current = realCount;
    }

    setItems((prev) => {
      const size = totalCount.current;

      // initial case [mount of hook]: items is null — we build the items array for the first time.
      if (prev === null) {
        // we want all mandatory pages to have loaded before we build the items array for the first time,
        // otherwise we will have empty items in the carousel.
        if (!getMandatoryPages().every((p) => loadedPages.current.has(p))) {
          return prev; // return null, because we don't have all mandatory pages loaded yet
        }

        const next: Array<CarouselItem | undefined> = [];
        for (const [loadedPage, pagePhotos] of loadedPages.current) {
          const pageStart = (loadedPage - 1) * pageSize;
          for (let i = 0; i < pagePhotos.length && pageStart + i < size; i++)
            next[pageStart + i] = pagePhotos[i];
        }
        return next;
      }

      // subsequent case: items is already an array — we just update the items array with the new photos from the loaded page.
      const next = prev.length === size ? prev.slice() : prev.slice(0, size);
      for (let i = 0; i < photos.length && start + i < size; i++)
        next[start + i] = photos[i];
      return next;
    });
  }

  function loadPage(page: number) {
    if (page < 1 || page > pageCount()) return;
    if (loadedPages.current.has(page) || pagesLoading.current.has(page)) return;

    const thisRequest = requestId.current;
    pagesLoading.current.add(page);

    fetchPicsumPage(page, pageSize, imageSource)
      .then((photos) => {
        if (requestId.current !== thisRequest) return;
        if (photos.some((photo) => photo.source === "fallback")) {
          setUsingFallbackSource(true);
        }
        const pageItems = photos.map(toCarouselItem);
        loadedPages.current.set(page, pageItems);
        pagesLoading.current.delete(page);
        addPageToItems(page, pageItems);
      })
      .catch((err: unknown) => {
        if (requestId.current !== thisRequest) return;
        pagesLoading.current.delete(page);
        // if page is a mandatory startup page, then we show the error message, otherwise we ignore it
        if (getMandatoryPages().includes(page)) {
          setError(
            err instanceof Error ? err.message : "Failed to load images",
          );
        }
      });
  }

  function ensureIndicesInView([firstItemIndex, lastItemIndex]: number[]) {
    const lastPage = pageCount();
    const wrapPage = (page: number) => ((page - 1 + lastPage) % lastPage) + 1;

    const pagesInView = new Set<number>();
    pagesInView.add(Math.floor(firstItemIndex / pageSize) + 1);
    pagesInView.add(Math.floor(lastItemIndex / pageSize) + 1);

    /* prefrech method: load the pages in view and their immediate neighbors (next and previous)
     * if we want to display first page, then we fetch:
     * - the first page
     * - the page after first page
     * - the last page
     * - the page before last page
     * we use wrapPage to ensure that we don't go out of bounds when fetching the next and previous pages.
     * this way, we ensure that the user always has a smooth experience when navigating through the carousel,
     * as the next and previous pages are already loaded and ready to be displayed.
     */
    for (const page of pagesInView) {
      loadPage(page);
      loadPage(wrapPage(page + 1)); // forward page (next)
      loadPage(wrapPage(page - 1)); // backward page (previous)
    }
  }

  useEffect(() => {
    requestId.current += 1;
    loadedPages.current = new Map();
    pagesLoading.current = new Set();
    totalCount.current = count;
    setItems(null);
    setError(null);
    setUsingFallbackSource(false);
    ensureIndicesInView([0, count - 1]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, pageSize, imageSource]);

  return { items, error, usingFallbackSource, ensureIndicesInView };
}
