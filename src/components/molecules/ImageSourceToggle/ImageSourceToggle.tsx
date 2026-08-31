import { useImageSource } from "../../../context/ImageSourceContext";
import type { ImageSource } from "../../../lib/picsum";
import "./ImageSourceToggle.css";

const OPTIONS: { value: ImageSource; label: string }[] = [
  { value: "picsum", label: "Picsum" },
  { value: "fallback", label: "LoremFlickr" },
];

export function ImageSourceToggle() {
  const { imageSource, setImageSource } = useImageSource();

  return (
    <div className="image-source-toggle">
      <span className="image-source-toggle__label">Image source</span>
      <div role="radiogroup" aria-label="Image source" className="image-source-toggle__group">
        {OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={imageSource === option.value}
            className={`nav-pill${imageSource === option.value ? " is-active" : ""}`}
            onClick={() => setImageSource(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
