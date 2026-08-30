import type { ReactNode } from "react";
import { Container } from "../../atoms/Container/Container";
import { StatusMessage } from "../../molecules/StatusMessage/StatusMessage";
import { InfiniteCarousel } from "../InfiniteCarousel/InfiniteCarousel";
import { useCarouselItems } from "../../../hooks/useCarouselItems";
import { useMeasuredHeight } from "../../../hooks/useMeasuredHeight";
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
  const { items, error, ensureIndicesInView } = useCarouselItems(
    count,
    pageSize,
  );
  const [viewportRef, height] = useMeasuredHeight<HTMLDivElement>();

  return (
    <section className="carousel-section">
      <Container>
        <h2>{title}</h2>
        <p className="carousel-section__description">{description}</p>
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
