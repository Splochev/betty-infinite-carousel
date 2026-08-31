import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCarouselItems } from "./useCarouselItems";
import { ImageSourceProvider } from "../context/ImageSourceContext";
import type { PicsumPhoto } from "../lib/picsum";
import { fetchPicsumPage } from "../lib/picsum";

vi.mock("../lib/picsum", async () => {
  const actual =
    await vi.importActual<typeof import("../lib/picsum")>("../lib/picsum");
  return {
    ...actual,
    fetchPicsumPage: vi.fn(),
  };
});

const mockFetchPicsumPage = vi.mocked(fetchPicsumPage);

function photo(id: string, overrides: Partial<PicsumPhoto> = {}): PicsumPhoto {
  return {
    id,
    author: "Jane Doe",
    width: 4,
    height: 3,
    url: "",
    download_url: "",
    ...overrides,
  };
}

function wrapper({ children }: { children: ReactNode }) {
  return <ImageSourceProvider>{children}</ImageSourceProvider>;
}

describe("useCarouselItems", () => {
  beforeEach(() => {
    mockFetchPicsumPage.mockReset();
  });

  it("starts with null items and no error before any page resolves", () => {
    mockFetchPicsumPage.mockReturnValue(new Promise(() => {}));

    const { result } = renderHook(() => useCarouselItems(3), { wrapper });

    expect(result.current.items).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it("populates items once the (single) mandatory page resolves", async () => {
    mockFetchPicsumPage.mockResolvedValue([photo("0"), photo("1"), photo("2")]);

    const { result } = renderHook(() => useCarouselItems(3, 10), { wrapper });

    await waitFor(() => expect(result.current.items).not.toBeNull());
    expect(result.current.items).toHaveLength(3);
    expect(result.current.items?.map((item) => item?.id)).toEqual([
      "0",
      "1",
      "2",
    ]);
    expect(result.current.error).toBeNull();
  });

  it("waits for both the first and last page before building items, when there is more than one page", async () => {
    mockFetchPicsumPage.mockImplementation((page) =>
      Promise.resolve(
        page === 1 ? [photo("0"), photo("1")] : [photo("2"), photo("3")],
      ),
    );

    const { result } = renderHook(() => useCarouselItems(4, 2), { wrapper });

    await waitFor(() => expect(result.current.items).not.toBeNull());
    expect(result.current.items?.map((item) => item?.id)).toEqual([
      "0",
      "1",
      "2",
      "3",
    ]);
  });

  it("only fetches each mandatory page once, even though neighbors overlap", async () => {
    mockFetchPicsumPage.mockResolvedValue([photo("0"), photo("1")]);

    renderHook(() => useCarouselItems(4, 2), { wrapper });

    await waitFor(() => expect(mockFetchPicsumPage).toHaveBeenCalled());
    // give any duplicate calls a chance to fire before asserting
    await new Promise((resolve) => setTimeout(resolve, 0));

    const pagesRequested = mockFetchPicsumPage.mock.calls.map(
      (call) => call[0],
    );
    expect(new Set(pagesRequested).size).toBe(pagesRequested.length);
  });

  it("sets an error when a mandatory page fails to load", async () => {
    mockFetchPicsumPage.mockRejectedValue(new Error("picsum is down"));

    const { result } = renderHook(() => useCarouselItems(3, 10), { wrapper });

    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.error).toBe("picsum is down");
    expect(result.current.items).toBeNull();
  });

  it("flags usingFallbackSource once a loaded page comes from the fallback provider", async () => {
    mockFetchPicsumPage.mockResolvedValue([
      photo("fb-1-0", { source: "fallback" }),
      photo("fb-1-1", { source: "fallback" }),
    ]);

    const { result } = renderHook(() => useCarouselItems(2, 10), { wrapper });

    await waitFor(() => expect(result.current.usingFallbackSource).toBe(true));
    expect(result.current.items).not.toBeNull();
  });

  it("passes the current image source through to fetchPicsumPage", async () => {
    mockFetchPicsumPage.mockResolvedValue([photo("0")]);

    renderHook(() => useCarouselItems(1, 10), { wrapper });

    await waitFor(() => expect(mockFetchPicsumPage).toHaveBeenCalled());
    expect(mockFetchPicsumPage).toHaveBeenCalledWith(1, 10, "picsum");
  });

  it("resets items and re-fetches when count changes", async () => {
    // return a full page every time (pageSize-many items), so the "API returned fewer than
    // requested" truncation logic in addPageToItems never kicks in and shrinks totalCount.
    mockFetchPicsumPage.mockImplementation((page, pageSize = 10) =>
      Promise.resolve(
        Array.from({ length: pageSize }, (_, i) => photo(`p${page}-${i}`)),
      ),
    );

    const { result, rerender } = renderHook(
      ({ count }) => useCarouselItems(count, 10),
      { wrapper, initialProps: { count: 3 } },
    );

    await waitFor(() => expect(result.current.items).not.toBeNull());
    const firstBatch = result.current.items;

    rerender({ count: 5 });
    expect(result.current.items).toBeNull();

    await waitFor(() => expect(result.current.items).not.toBeNull());
    expect(result.current.items).toHaveLength(5);
    expect(result.current.items).not.toBe(firstBatch);
  });
});
