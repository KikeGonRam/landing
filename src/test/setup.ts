import * as matchers from "@testing-library/jest-dom/matchers";
import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, expect, vi } from "vitest";

expect.extend(matchers);

// Algunas versiones de Node exponen un localStorage global incompleto que tapa al de jsdom.
// Se instala uno en memoria para que las pruebas se comporten igual en cualquier version.
if (typeof window.localStorage?.getItem !== "function") {
  const store = new Map<string, string>();
  const memoryStorage: Storage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key) => store.get(key) ?? null,
    key: (index) => [...store.keys()][index] ?? null,
    removeItem: (key) => void store.delete(key),
    setItem: (key, value) => void store.set(key, String(value)),
  };
  Object.defineProperty(window, "localStorage", { value: memoryStorage, configurable: true });
  Object.defineProperty(globalThis, "localStorage", { value: memoryStorage, configurable: true });
}


Object.defineProperty(window, "matchMedia", {
  writable: true,
  configurable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

// jsdom no implementa estas APIs del navegador; el sitio las usa al montar (scroll suave, animaciones).
class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal("ResizeObserver", ResizeObserverMock);
// Las animaciones del sitio piden fotogramas en bucle; si piden uno cuando jsdom ya se desmontó, fallaría con
// "requestAnimationFrame is not defined". Se reemplazan por temporizadores de Node, que siempre existen.
const framesPendientes = new Set<ReturnType<typeof setTimeout>>();
vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
  const id = setTimeout(() => {
    framesPendientes.delete(id);
    callback(Date.now());
  }, 16);
  framesPendientes.add(id);
  return id as unknown as number;
});
vi.stubGlobal("cancelAnimationFrame", (id: number) => {
  const timer = id as unknown as ReturnType<typeof setTimeout>;
  clearTimeout(timer);
  framesPendientes.delete(timer);
});
window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;

beforeAll(() => {
  const mockCtx = {
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    () => mockCtx as unknown as CanvasRenderingContext2D
  );
});

afterEach(() => {
  cleanup();
});

// Cancela los fotogramas pendientes antes de que Vitest desmonte jsdom: si se ejecutaran después,
// ScrollTrigger de GSAP llamaría a requestAnimationFrame cuando ya no existe.
afterAll(() => {
  framesPendientes.forEach((timer) => clearTimeout(timer));
  framesPendientes.clear();
});
