import { createContext, useContext, useState, type ReactNode } from "react";
import type { ImageSource } from "../lib/picsum";

interface ImageSourceContextValue {
  imageSource: ImageSource;
  setImageSource: (source: ImageSource) => void;
}

const ImageSourceContext = createContext<ImageSourceContextValue | null>(null);

export function ImageSourceProvider({ children }: { children: ReactNode }) {
  const [imageSource, setImageSource] = useState<ImageSource>("picsum");
  return (
    <ImageSourceContext.Provider value={{ imageSource, setImageSource }}>
      {children}
    </ImageSourceContext.Provider>
  );
}

export function useImageSource() {
  const context = useContext(ImageSourceContext);
  if (!context) {
    throw new Error("useImageSource must be used within an ImageSourceProvider");
  }
  return context;
}
