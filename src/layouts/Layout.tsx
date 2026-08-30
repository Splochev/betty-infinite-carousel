import { Outlet } from "react-router-dom";
import { PageHeader } from "../components/molecules/PageHeader/PageHeader";
import { PageNav } from "../components/molecules/PageNav/PageNav";
import "./Layout.css";

export function Layout() {
  return (
    <main className="app-layout">
      <PageHeader />
      <PageNav />
      <Outlet />
    </main>
  );
}
