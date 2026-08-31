import type { ReactNode } from "react";
import { Container } from "../../atoms/Container/Container";
import { StatusMessage } from "../../molecules/StatusMessage/StatusMessage";
import { InfiniteCarousel } from "../InfiniteCarousel/InfiniteCarousel";
import { useCarouselItems } from "../../../hooks/useCarouselItems";
import { useMeasuredHeight } from "../../../hooks/useMeasuredHeight";
import { useImageSource } from "../../../context/ImageSourceContext";
import "./CarouselSection.css";

interface CarouselSectionProps {
  title: string;
  description: string;
  count: number;
  pageSize?: number;
  children?: ReactNode;
}

export function CarouselSection({
  title,
  description,
  count,
  pageSize,
  children,
}: CarouselSectionProps) {
  const { items, error, usingFallbackSource, ensureIndicesInView } =
    useCarouselItems(count, pageSize);
  const { imageSource } = useImageSource();
  const [viewportRef, height] = useMeasuredHeight<HTMLDivElement>();
  const showFallbackWarning =
    usingFallbackSource && imageSource === "picsum" && !error;

  return (
    <section className="carousel-section">
      <Container>
        <h2>{title}</h2>
        <p className="carousel-section__description">{description}</p>
        {showFallbackWarning && (
          <p className="carousel-section__fallback-warning" role="status">
            picsum.photos is unavailable right now — showing placeholder images
            from a backup source instead.
          </p>
        )}
        {children}
      </Container>
      <div className="carousel-section__viewport" ref={viewportRef}>
        {error && (
          <StatusMessage tone="error">
            Couldn't load images: {error}
          </StatusMessage>
        )}
        {!error && !items && (
          <StatusMessage>Loading {count} images…</StatusMessage>
        )}
        {items && height > 0 && (
          <InfiniteCarousel
            items={items}
            height={height}
            onIndicesInView={ensureIndicesInView}
          />
        )}
      </div>
    </section>
  );
}
