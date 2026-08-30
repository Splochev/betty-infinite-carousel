import type { CarouselItem } from "../components/organisms/InfiniteCarousel/types";

export interface PicsumPhoto {
  id: string;
  author: string;
  width: number;
  height: number;
  url: string;
  download_url: string;
}

export const PAGE_SIZE = 100;
export const MAX_PAGE_SIZE = 100;
const RENDER_HEIGHT = 480;

export function fetchPicsumPage(
  page: number,
  pageSize: number = PAGE_SIZE,
): Promise<PicsumPhoto[]> {
  return fetch(
    `https://picsum.photos/v2/list?page=${page}&limit=${pageSize}`,
  ).then((res) => {
    if (!res.ok) throw new Error(`Picsum request failed: ${res.status}`);
    return res.json() as Promise<PicsumPhoto[]>;
  });
}

export function toCarouselItem(photo: PicsumPhoto): CarouselItem {
  const width = Math.round(RENDER_HEIGHT * (photo.width / photo.height));
  return {
    id: photo.id,
    src: `https://picsum.photos/id/${photo.id}/${width}/${RENDER_HEIGHT}`,
    alt: `Photograph by ${photo.author}`,
    width: photo.width,
    height: photo.height,
  };
}
