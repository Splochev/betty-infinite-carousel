import { CarouselSection } from "../components/organisms/CarouselSection/CarouselSection";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import type { GalleryConfig } from "../config/galleries";

type GalleryPageProps = Pick<GalleryConfig, "title" | "description" | "count">;

export function GalleryPage({ title, description, count }: GalleryPageProps) {
  useDocumentTitle(`Infinite Scroll Carousel | ${count}`);

  return (
    <CarouselSection title={title} description={description} count={count} />
  );
}
