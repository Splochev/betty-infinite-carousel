import { CoreNumberField } from "../components/molecules/CoreNumberField/CoreNumberField";
import { CarouselSection } from "../components/organisms/CarouselSection/CarouselSection";
import { useDebouncedNumber } from "../hooks/useDebouncedNumber";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { MAX_PAGE_SIZE } from "../lib/picsum";
import "./DynamicGalleryPage.css";

const DEFAULT_MAX_IMAGES = 1000;
const DEFAULT_PAGE_SIZE = 100;

export function DynamicGalleryPage() {
  useDocumentTitle("Infinite Scroll Carousel | Dynamic");

  const maxImages = useDebouncedNumber(
    DEFAULT_MAX_IMAGES,
    1,
    Number.MAX_SAFE_INTEGER,
  );
  const pageSize = useDebouncedNumber(DEFAULT_PAGE_SIZE, 1, MAX_PAGE_SIZE);

  return (
    <CarouselSection
      title="Dynamic"
      description={`Fetching up to ${maxImages.value} images, ${pageSize.value} per page — same pagination logic as the galleries above, both knobs exposed.`}
      count={maxImages.value}
      pageSize={pageSize.value}
    >
      <div className="dynamic-controls">
        <CoreNumberField
          label="Max images"
          min={1}
          value={maxImages.text}
          onChange={maxImages.setText}
        />
        <CoreNumberField
          label="Images per page"
          min={1}
          max={MAX_PAGE_SIZE}
          value={pageSize.text}
          onChange={pageSize.setText}
        />
        <span className="dynamic-controls__hint">
          Picsum caps this at {MAX_PAGE_SIZE} server-side.
        </span>
      </div>
    </CarouselSection>
  );
}
