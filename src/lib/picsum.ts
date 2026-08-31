import type { CarouselItem } from "../components/organisms/InfiniteCarousel/types";

export type ImageSource = "picsum" | "fallback";

export interface PicsumPhoto {
  id: string;
  author: string;
  width: number;
  height: number;
  url: string;
  download_url: string;
  source?: "fallback";
}

export const PAGE_SIZE = 100;
export const MAX_PAGE_SIZE = 100;
const RENDER_HEIGHT = 480;

const FALLBACK_DIMENSIONS: Array<[number, number]> = [
  [1200, 900],
  [900, 1200],
  [1600, 900],
  [1000, 1000],
  [1200, 800],
];

// picsum.photos occasionally has origin outages (Cloudflare 522s, or just hanging) that the browser
// reports as a CORS error rather than a 5xx, since the error page carries no Access-Control-Allow-Origin
// header. LoremFlickr needs no list call, so it can't fail the same way and keeps the carousel populated.
function fetchFallbackPage(
  page: number,
  pageSize: number,
): Promise<PicsumPhoto[]> {
  const photos: PicsumPhoto[] = Array.from({ length: pageSize }, (_, i) => {
    const [width, height] = FALLBACK_DIMENSIONS[i % FALLBACK_DIMENSIONS.length];
    return {
      id: `fb-${page}-${i}`,
      author: "LoremFlickr",
      width,
      height,
      url: "",
      download_url: "",
      source: "fallback",
    };
  });
  return Promise.resolve(photos);
}

const PICSUM_TIMEOUT_MS = 2000;

export function fetchPicsumPage(
  page: number,
  pageSize: number = PAGE_SIZE,
  source: ImageSource = "picsum",
): Promise<PicsumPhoto[]> {
  if (source === "fallback") return fetchFallbackPage(page, pageSize);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), PICSUM_TIMEOUT_MS);

  return fetch(`https://picsum.photos/v2/list?page=${page}&limit=${pageSize}`, {
    signal: controller.signal,
  })
    .then((res) => {
      if (!res.ok) throw new Error(`Picsum request failed: ${res.status}`);
      return res.json() as Promise<PicsumPhoto[]>;
    })
    .catch(() => fetchFallbackPage(page, pageSize))
    .finally(() => clearTimeout(timeout));
}

export function toCarouselItem(photo: PicsumPhoto): CarouselItem {
  const width = Math.round(RENDER_HEIGHT * (photo.width / photo.height));
  const src =
    photo.source === "fallback"
      ? `https://loremflickr.com/${width}/${RENDER_HEIGHT}/all?lock=${photo.id.replace(/\D/g, "")}`
      : `https://picsum.photos/id/${photo.id}/${width}/${RENDER_HEIGHT}`;
  return {
    id: photo.id,
    src,
    alt: `Photograph by ${photo.author}`,
    width: photo.width,
    height: photo.height,
  };
}
