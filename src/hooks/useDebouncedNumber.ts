import { useEffect, useState } from "react";

const APPLY_DELAY_MS = 500;

// Gets a number and clamps it to the given range. Returns the clamped value.
// e.g clamp(5, 1, 10) => 5, clamp(-1, 1, 10) => 1, clamp(15, 1, 10) => 10
function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function useDebouncedNumber(initial: number, min: number, max: number) {
  const [text, setText] = useState(String(initial));
  const [value, setValue] = useState(initial);

  useEffect(() => {
    const parsed = Number(text);
    if (text.trim() === "" || !Number.isFinite(parsed)) return;
    const id = setTimeout(() => {
      const next = clamp(Math.floor(parsed), min, max);
      setValue(next);
      setText(String(next));
    }, APPLY_DELAY_MS);
    return () => clearTimeout(id);
  }, [text, min, max]);

  return { text, setText, value };
}
