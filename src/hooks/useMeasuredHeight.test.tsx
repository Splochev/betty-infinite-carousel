import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useMeasuredHeight } from "./useMeasuredHeight";

type ObserveCallback = ConstructorParameters<typeof ResizeObserver>[0];

class MockResizeObserver {
  static instances: MockResizeObserver[] = [];
  callback: ObserveCallback;
  disconnected = false;

  constructor(callback: ObserveCallback) {
    this.callback = callback;
    MockResizeObserver.instances.push(this);
  }

  observe() {}
  unobserve() {}
  disconnect() {
    this.disconnected = true;
  }

  trigger(height: number) {
    this.callback(
      [{ contentRect: { height } } as ResizeObserverEntry],
      this as unknown as ResizeObserver,
    );
  }
}

function Probe({ onHeight }: { onHeight: (h: number) => void }) {
  const [ref, height] = useMeasuredHeight<HTMLDivElement>();
  onHeight(height);
  return <div ref={ref} data-testid="measured" />;
}

describe("useMeasuredHeight", () => {
  const originalResizeObserver = global.ResizeObserver;

  beforeEach(() => {
    MockResizeObserver.instances = [];
    global.ResizeObserver =
      MockResizeObserver as unknown as typeof ResizeObserver;
  });

  afterEach(() => {
    global.ResizeObserver = originalResizeObserver;
  });

  it("starts at the element's clientHeight", () => {
    const heights: number[] = [];
    render(<Probe onHeight={(h) => heights.push(h)} />);

    expect(heights[0]).toBe(0);
  });

  it("updates height when the ResizeObserver reports a new size", () => {
    const heights: number[] = [];
    render(<Probe onHeight={(h) => heights.push(h)} />);

    const observer = MockResizeObserver.instances[0];
    act(() => observer.trigger(123.4));

    expect(heights[heights.length - 1]).toBe(123);
  });

  it("rounds the reported height", () => {
    const heights: number[] = [];
    render(<Probe onHeight={(h) => heights.push(h)} />);

    const observer = MockResizeObserver.instances[0];
    act(() => observer.trigger(200.5));

    expect(heights[heights.length - 1]).toBe(201);
  });

  it("disconnects the observer on unmount", () => {
    const { unmount } = render(<Probe onHeight={() => {}} />);
    const observer = MockResizeObserver.instances[0];

    expect(observer.disconnected).toBe(false);
    unmount();
    expect(observer.disconnected).toBe(true);
  });
});
