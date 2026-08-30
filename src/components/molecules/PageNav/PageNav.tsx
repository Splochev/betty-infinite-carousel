import { NavPill } from "../../atoms/NavPill/NavPill";
import { GALLERIES } from "../../../config/galleries";
import "./PageNav.css";

export function PageNav() {
  return (
    <nav className="page-nav" aria-label="Demo pages">
      {GALLERIES.map((gallery) => (
        <NavPill
          key={gallery.path}
          to={gallery.path}
          end={gallery.path === "/"}
        >
          {gallery.navLabel}
        </NavPill>
      ))}
      <NavPill to="/dynamic">Dynamic</NavPill>
    </nav>
  );
}
