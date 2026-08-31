import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useDocumentTitle } from "./useDocumentTitle";

describe("useDocumentTitle", () => {
  it("sets document.title to the given value", () => {
    renderHook(() => useDocumentTitle("Gallery"));
    expect(document.title).toBe("Gallery");
  });

  it("updates document.title when the title prop changes", () => {
    const { rerender } = renderHook(({ title }) => useDocumentTitle(title), {
      initialProps: { title: "First" },
    });
    expect(document.title).toBe("First");

    rerender({ title: "Second" });
    expect(document.title).toBe("Second");
  });

  it("restores the previous title on unmount", () => {
    document.title = "Original";
    const { unmount } = renderHook(() => useDocumentTitle("Gallery"));
    expect(document.title).toBe("Gallery");

    unmount();
    expect(document.title).toBe("Original");
  });
});
