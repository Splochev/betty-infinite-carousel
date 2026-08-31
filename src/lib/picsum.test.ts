import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  fetchPicsumPage,
  MAX_PAGE_SIZE,
  PAGE_SIZE,
  toCarouselItem,
  type PicsumPhoto,
} from "./picsum";

const RENDER_HEIGHT = 480;

function makePhoto(overrides: Partial<PicsumPhoto> = {}): PicsumPhoto {
  return {
    id: "42",
    author: "Jane Doe",
    width: 4000,
    height: 3000,
    url: "https://picsum.photos/id/42/4000/3000",
    download_url: "https://picsum.photos/id/42/4000/3000",
    ...overrides,
  };
}

describe("PAGE_SIZE / MAX_PAGE_SIZE", () => {
  it("caps at the same value picsum enforces server-side", () => {
    expect(PAGE_SIZE).toBe(100);
    expect(MAX_PAGE_SIZE).toBe(100);
  });
});

describe("toCarouselItem", () => {
  it("builds a picsum.photos src scaled to RENDER_HEIGHT, preserving aspect ratio", () => {
    const photo = makePhoto({ id: "42", width: 4000, height: 3000 });
    const item = toCarouselItem(photo);
    const expectedWidth = Math.round(RENDER_HEIGHT * (4000 / 3000));

    expect(item.id).toBe("42");
    expect(item.src).toBe(
      `https://picsum.photos/id/42/${expectedWidth}/${RENDER_HEIGHT}`,
    );
    expect(item.width).toBe(4000);
    expect(item.height).toBe(3000);
    expect(item.alt).toBe("Photograph by Jane Doe");
  });

  it("builds a loremflickr src for fallback photos, using digits from the id as the lock seed", () => {
    const photo = makePhoto({
      id: "fb-3-7",
      width: 1200,
      height: 900,
      source: "fallback",
    });
    const item = toCarouselItem(photo);
    const expectedWidth = Math.round(RENDER_HEIGHT * (1200 / 900));

    expect(item.src).toBe(
      `https://loremflickr.com/${expectedWidth}/${RENDER_HEIGHT}/all?lock=37`,
    );
  });
});

describe("fetchPicsumPage", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("resolves with the photos returned by picsum on a successful request", async () => {
    const photos = [makePhoto({ id: "1" }), makePhoto({ id: "2" })];
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(photos),
    }) as unknown as typeof fetch;

    const result = await fetchPicsumPage(1, 2);

    expect(result).toEqual(photos);
    expect(global.fetch).toHaveBeenCalledWith(
      "https://picsum.photos/v2/list?page=1&limit=2",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("falls back to placeholder photos when picsum responds with a non-ok status", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 522,
      json: () => Promise.resolve([]),
    }) as unknown as typeof fetch;

    const result = await fetchPicsumPage(1, 3);

    expect(result).toHaveLength(3);
    expect(result.every((photo) => photo.source === "fallback")).toBe(true);
  });

  it("falls back to placeholder photos when the fetch itself rejects (e.g. a CORS error)", async () => {
    global.fetch = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));

    const result = await fetchPicsumPage(2, 4);

    expect(result).toHaveLength(4);
    expect(result.every((photo) => photo.source === "fallback")).toBe(true);
    expect(result[0].id).toBe("fb-2-0");
  });

  it("falls back once the request hangs past the internal timeout", async () => {
    global.fetch = vi.fn(
      (_url: string, options?: { signal?: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          options?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        }),
    ) as unknown as typeof fetch;

    const promise = fetchPicsumPage(1, 5);
    await vi.advanceTimersByTimeAsync(2500);
    const result = await promise;

    expect(result).toHaveLength(5);
    expect(result.every((photo) => photo.source === "fallback")).toBe(true);
  });

  it("skips picsum entirely when the fallback source is explicitly requested", async () => {
    global.fetch = vi.fn();

    const result = await fetchPicsumPage(1, 5, "fallback");

    expect(global.fetch).not.toHaveBeenCalled();
    expect(result).toHaveLength(5);
    expect(result.every((photo) => photo.source === "fallback")).toBe(true);
  });

  it("defaults to PAGE_SIZE when no pageSize is given", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([]),
    }) as unknown as typeof fetch;

    await fetchPicsumPage(1);

    expect(global.fetch).toHaveBeenCalledWith(
      `https://picsum.photos/v2/list?page=1&limit=${PAGE_SIZE}`,
      expect.anything(),
    );
  });
});
