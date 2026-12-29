import "@testing-library/jest-dom/vitest";
import { createElement, forwardRef, type ReactNode } from "react";
import { vi } from "vitest";

vi.mock("@react-three/fiber", () => ({
  Canvas: ({ children }: { children: ReactNode }) => createElement("div", null, children),
  useFrame: () => {},
}));

vi.mock("@react-three/drei", () => ({
  Float: ({ children }: { children: ReactNode }) => createElement("div", null, children),
  RoundedBox: forwardRef<HTMLDivElement, { children?: ReactNode }>(
    ({ children }, ref) => createElement("div", { ref }, children),
  ),
}));

if (typeof window !== "undefined") {
  if (!window.matchMedia) {
    window.matchMedia = (query: string) =>
      ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList;
  }

  if (!window.IntersectionObserver) {
    window.IntersectionObserver = class IntersectionObserver {
      readonly root = null;
      readonly rootMargin = "";
      readonly thresholds = [];
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    };
  }

  if (!window.ResizeObserver) {
    window.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
}
