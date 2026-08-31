import { Outlet } from "react-router-dom";
import { PageHeader } from "../components/molecules/PageHeader/PageHeader";
import { PageNav } from "../components/molecules/PageNav/PageNav";
import { ImageSourceToggle } from "../components/molecules/ImageSourceToggle/ImageSourceToggle";
import { ImageSourceProvider } from "../context/ImageSourceContext";
import "./Layout.css";

export function Layout() {
  return (
    <ImageSourceProvider>
      <main className="app-layout">
        <PageHeader />
        <ImageSourceToggle />
        <PageNav />
        <Outlet />
      </main>
    </ImageSourceProvider>
  );
}
