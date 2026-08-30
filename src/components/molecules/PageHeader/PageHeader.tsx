import { Container } from "../../atoms/Container/Container";
import "./PageHeader.css";

export function PageHeader() {
  return (
    <header className="page-header">
      <Container>
        <h1>Infinite Scroll Carousel</h1>
        <p>
          Scroll horizontally (trackpad, mouse wheel, or touch swipe) — it loops
          forever in either direction. No arrows, no buttons.
        </p>
      </Container>
    </header>
  );
}
