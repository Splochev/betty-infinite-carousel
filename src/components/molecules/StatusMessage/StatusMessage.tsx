import type { ReactNode } from "react";
import "./StatusMessage.css";

interface StatusMessageProps {
  tone?: "default" | "error";
  children: ReactNode;
}

export function StatusMessage({
  tone = "default",
  children,
}: StatusMessageProps) {
  return (
    <p
      className={`status-message${tone === "error" ? " status-message--error" : ""}`}
    >
      {children}
    </p>
  );
}
