import { afterEach, beforeEach, vi } from "vitest";

let consoleErrors: string[] = [];
let consoleErrorSpy: ReturnType<typeof vi.spyOn> | null = null;

beforeEach(() => {
  if (typeof document === "undefined") return;
  consoleErrors = [];
  consoleErrorSpy = vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    consoleErrors.push(args.map((a) => (a instanceof Error ? a.message : String(a))).join(" "));
  });
});

// Vitest `globals` kapalı olduğu için Testing Library otomatik temizlik yapmaz; jsdom testlerinde DOM'u sıfırla
// ve beklenmeyen console.error / React dev uyarılarında testi düşür.
afterEach(async () => {
  if (typeof document === "undefined") return;
  const { cleanup } = await import("@testing-library/react");
  cleanup();
  consoleErrorSpy?.mockRestore();
  consoleErrorSpy = null;
  if (consoleErrors.length > 0) {
    const messages = consoleErrors.join("\n---\n");
    consoleErrors = [];
    throw new Error(`Beklenmeyen console.error / React uyarısı:\n${messages}`);
  }
});
