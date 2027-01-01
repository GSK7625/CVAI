import assert from "node:assert/strict";
import test from "node:test";
import { createElement, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { useImageSource } from "./useImageSource.ts";

test("missing or blank URLs use the fallback", () => {
  function Empty() {
    return useImageSource("   ").imageSrc ?? "fallback";
  }
  assert.equal(renderToStaticMarkup(createElement(Empty)), "fallback");
});

test("a failed image falls back and changing the URL allows a retry", () => {
  const seen: (string | undefined)[] = [];
  function Probe() {
    const [step, setStep] = useState(0);
    const { imageSrc, onImageError } = useImageSource(step === 2 ? "b.png" : "a.png");
    seen.push(imageSrc);
    if (step === 0) onImageError();
    if (step < 3) setStep(step + 1);
    return null;
  }
  renderToStaticMarkup(createElement(Probe));
  assert.deepEqual(seen, ["a.png", undefined, "b.png", "a.png"]);
});
