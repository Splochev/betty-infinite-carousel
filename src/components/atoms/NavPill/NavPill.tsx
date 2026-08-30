import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";
import "./NavPill.css";

interface NavPillProps {
  to: string;
  end?: boolean;
  children: ReactNode;
}

export function NavPill({ to, end, children }: NavPillProps) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) => `nav-pill${isActive ? " is-active" : ""}`}
    >
      {children}
    </NavLink>
  );
}
