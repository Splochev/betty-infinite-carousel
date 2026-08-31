import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useDebouncedNumber } from "./useDebouncedNumber";

describe("useDebouncedNumber", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts with the initial value as both text and value", () => {
    const { result } = renderHook(() => useDebouncedNumber(10, 1, 100));

    expect(result.current.text).toBe("10");
    expect(result.current.value).toBe(10);
  });

  it("updates text immediately but only applies value after the debounce delay", () => {
    const { result } = renderHook(() => useDebouncedNumber(10, 1, 100));

    act(() => result.current.setText("42"));
    expect(result.current.text).toBe("42");
    expect(result.current.value).toBe(10);

    act(() => vi.advanceTimersByTime(500));
    expect(result.current.value).toBe(42);
    expect(result.current.text).toBe("42");
  });

  it("clamps the applied value to the given min/max range", () => {
    const { result } = renderHook(() => useDebouncedNumber(10, 1, 100));

    act(() => result.current.setText("500"));
    act(() => vi.advanceTimersByTime(500));
    expect(result.current.value).toBe(100);
    expect(result.current.text).toBe("100");

    act(() => result.current.setText("-5"));
    act(() => vi.advanceTimersByTime(500));
    expect(result.current.value).toBe(1);
  });

  it("floors fractional input before clamping", () => {
    const { result } = renderHook(() => useDebouncedNumber(10, 1, 100));

    act(() => result.current.setText("7.9"));
    act(() => vi.advanceTimersByTime(500));

    expect(result.current.value).toBe(7);
  });

  it("does not schedule an update for blank or non-numeric text", () => {
    const { result } = renderHook(() => useDebouncedNumber(10, 1, 100));

    act(() => result.current.setText(""));
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current.value).toBe(10);

    act(() => result.current.setText("not a number"));
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current.value).toBe(10);
  });

  it("resets the debounce timer on every keystroke, applying only the final value", () => {
    const { result } = renderHook(() => useDebouncedNumber(10, 1, 100));

    act(() => result.current.setText("4"));
    act(() => vi.advanceTimersByTime(300));
    act(() => result.current.setText("42"));
    act(() => vi.advanceTimersByTime(300));

    // 300ms + 300ms > 500ms, but the second keystroke should have reset the timer
    expect(result.current.value).toBe(10);

    act(() => vi.advanceTimersByTime(200));
    expect(result.current.value).toBe(42);
  });
});
