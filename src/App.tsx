import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import { Layout } from "./layouts/Layout";
import { GALLERIES } from "./config/galleries";
import { StatusMessage } from "./components/molecules/StatusMessage/StatusMessage";

const GalleryPage = lazy(() =>
  import("./pages/GalleryPage").then((m) => ({ default: m.GalleryPage })),
);
const DynamicGalleryPage = lazy(() =>
  import("./pages/DynamicGalleryPage").then((m) => ({
    default: m.DynamicGalleryPage,
  })),
);

const pageFallback = <StatusMessage>Loading page…</StatusMessage>;

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Layout />}>
        {GALLERIES.map((gallery) => {
          return (
            <Route
              key={gallery.path}
              index={gallery.path === "/"}
              path={gallery.path === "/" ? undefined : gallery.path.slice(1)}
              element={
                <Suspense fallback={pageFallback}>
                  <GalleryPage {...gallery} />
                </Suspense>
              }
            />
          );
        })}
        <Route
          path="dynamic"
          element={
            <Suspense fallback={pageFallback}>
              <DynamicGalleryPage />
            </Suspense>
          }
        />
      </Route>
    </Routes>
  );
}
