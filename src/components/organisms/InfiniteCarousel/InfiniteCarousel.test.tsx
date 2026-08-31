import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { InfiniteCarousel } from "./InfiniteCarousel";
import type { CarouselItem } from "./types";

function makeItems(count: number): CarouselItem[] {
  return Array.from({ length: count }, (_, i) => ({
    id: i,
    src: `https://example.com/${i}.jpg`,
    alt: `Photo ${i}`,
    width: 4,
    height: 3,
  }));
}

// jsdom doesn't implement the Pointer Capture APIs; stub them so the drag handlers
// (which call these unconditionally in endDrag) don't throw "not implemented".
beforeAll(() => {
  for (const method of [
    "setPointerCapture",
    "releasePointerCapture",
  ] as const) {
    Object.defineProperty(HTMLElement.prototype, method, {
      value: vi.fn(),
      writable: true,
      configurable: true,
    });
  }
  Object.defineProperty(HTMLElement.prototype, "hasPointerCapture", {
    value: vi.fn(() => true),
    writable: true,
    configurable: true,
  });

  // jsdom never lays anything out, so clientWidth/scrollWidth default to 0 for every element.
  // checkRecycle uses those to decide "are we near an edge?" — with both stuck at 0, it thinks
  // we're always at the edge and recycles (unmounting slots) on every pointer move in these tests.
  // Stubbing sane, fixed values gives our small simulated drags a safe middle zone to move in.
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get: () => 500,
  });
  Object.defineProperty(HTMLElement.prototype, "scrollWidth", {
    configurable: true,
    get: () => 5000,
  });
});

// Built from a plain Event rather than PointerEvent/MouseEvent, so assigning fields like
// clientX/button/pointerId just sets own properties instead of hitting read-only getters.
function pointerEvent(type: string, props: Record<string, unknown>) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  return Object.assign(event, props);
}

describe("InfiniteCarousel", () => {
  it("shows a fallback message when there are no items", () => {
    render(<InfiniteCarousel items={[]} height={200} />);
    expect(screen.getByText("No images to display.")).toBeInTheDocument();
  });

  it("renders loaded items as images and not-yet-loaded ones as placeholders", () => {
    const items: (CarouselItem | undefined)[] = [
      { id: 0, src: "https://example.com/0.jpg", alt: "Zero", width: 4, height: 3 },
      undefined,
      { id: 2, src: "https://example.com/2.jpg", alt: "Two", width: 4, height: 3 },
    ];
    const { container } = render(<InfiniteCarousel items={items} height={200} />);

    const slots = container.querySelectorAll("[data-slot-id]");
    expect(slots.length).toBeGreaterThan(0);

    const imgSrcs = Array.from(container.querySelectorAll("img")).map((img) =>
      img.getAttribute("src"),
    );
    expect(imgSrcs.length).toBeGreaterThan(0);
    for (const src of imgSrcs) {
      expect(["https://example.com/0.jpg", "https://example.com/2.jpg"]).toContain(
        src,
      );
    }

    // dataIndex 1 is undefined and, thanks to overscan wrapping, must show up somewhere.
    expect(
      container.querySelectorAll(".infinite-carousel__item--loading").length,
    ).toBeGreaterThan(0);
  });

  it("calls onItemClick with the clicked item and its data index on a plain click", () => {
    const items = makeItems(3);
    const handleClick = vi.fn();
    const { container } = render(
      <InfiniteCarousel items={items} height={200} onItemClick={handleClick} />,
    );

    const itemDiv = container.querySelector(
      ".infinite-carousel__item:not(.infinite-carousel__item--loading)",
    ) as HTMLElement;
    fireEvent.click(itemDiv);

    expect(handleClick).toHaveBeenCalledTimes(1);
    const [clickedItem, dataIndex] = handleClick.mock.calls[0];
    expect(items[dataIndex]).toEqual(clickedItem);
  });

  it("does not call onItemClick when there is no click handler wired up", () => {
    const items = makeItems(3);
    const { container } = render(<InfiniteCarousel items={items} height={200} />);

    const itemDiv = container.querySelector(
      ".infinite-carousel__item:not(.infinite-carousel__item--loading)",
    ) as HTMLElement;
    expect(() => fireEvent.click(itemDiv)).not.toThrow();
  });

  it("suppresses the click that follows a real mouse drag past the threshold", () => {
    const items = makeItems(5);
    const handleClick = vi.fn();
    const { container } = render(
      <InfiniteCarousel items={items} height={200} onItemClick={handleClick} />,
    );

    const track = container.querySelector(".infinite-carousel") as HTMLElement;
    const itemDiv = container.querySelector(
      ".infinite-carousel__item",
    ) as HTMLElement;

    fireEvent(
      track,
      pointerEvent("pointerdown", {
        pointerId: 1,
        pointerType: "mouse",
        button: 0,
        clientX: 100,
      }),
    );
    fireEvent(
      track,
      pointerEvent("pointermove", {
        pointerId: 1,
        pointerType: "mouse",
        clientX: 70,
      }),
    );
    fireEvent(
      track,
      pointerEvent("pointerup", {
        pointerId: 1,
        pointerType: "mouse",
        clientX: 70,
      }),
    );
    fireEvent.click(itemDiv);

    expect(handleClick).not.toHaveBeenCalled();
  });

  it("still fires onItemClick when the pointer barely moves, below the drag threshold", () => {
    const items = makeItems(5);
    const handleClick = vi.fn();
    const { container } = render(
      <InfiniteCarousel items={items} height={200} onItemClick={handleClick} />,
    );

    const track = container.querySelector(".infinite-carousel") as HTMLElement;
    const itemDiv = container.querySelector(
      ".infinite-carousel__item",
    ) as HTMLElement;

    fireEvent(
      track,
      pointerEvent("pointerdown", {
        pointerId: 1,
        pointerType: "mouse",
        button: 0,
        clientX: 100,
      }),
    );
    fireEvent(
      track,
      pointerEvent("pointermove", {
        pointerId: 1,
        pointerType: "mouse",
        clientX: 99,
      }),
    );
    fireEvent(
      track,
      pointerEvent("pointerup", {
        pointerId: 1,
        pointerType: "mouse",
        clientX: 99,
      }),
    );
    fireEvent.click(itemDiv);

    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it("ignores drags started with a non-primary mouse button", () => {
    const items = makeItems(5);
    const handleClick = vi.fn();
    const { container } = render(
      <InfiniteCarousel items={items} height={200} onItemClick={handleClick} />,
    );

    const track = container.querySelector(".infinite-carousel") as HTMLElement;
    const itemDiv = container.querySelector(
      ".infinite-carousel__item",
    ) as HTMLElement;

    fireEvent(
      track,
      pointerEvent("pointerdown", {
        pointerId: 1,
        pointerType: "mouse",
        button: 2,
        clientX: 100,
      }),
    );
    fireEvent(
      track,
      pointerEvent("pointermove", {
        pointerId: 1,
        pointerType: "mouse",
        clientX: 50,
      }),
    );
    fireEvent(
      track,
      pointerEvent("pointerup", {
        pointerId: 1,
        pointerType: "mouse",
        clientX: 50,
      }),
    );
    // right-click drag never armed dragging, so the click that follows fires normally.
    fireEvent.click(itemDiv);

    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it("reports the rendered data indexes via onIndicesInView", () => {
    const items = makeItems(5);
    const handleIndicesInView = vi.fn();
    render(
      <InfiniteCarousel
        items={items}
        height={200}
        onIndicesInView={handleIndicesInView}
      />,
    );

    expect(handleIndicesInView).toHaveBeenCalled();
    const indices = handleIndicesInView.mock.calls[0][0] as number[];
    expect(indices.length).toBeGreaterThan(0);
    for (const index of indices) {
      expect(index).toBeGreaterThanOrEqual(0);
      expect(index).toBeLessThan(5);
    }
  });
});
