// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

/**
 * F13.4 (dış #14a): profil geri çağrısı async'tir. `await` sürerken oturum kapanır ya da yeni bir profil anlık
 * görüntüsü gelirse, eski çağrı state yazmamalı. Firebase modülleri burada yalnızca olay kaynağı olarak
 * taklit edilir (uygulama kodu değil; test verisi bu dosyada kalır).
 */
const fb = vi.hoisted(() => ({
  authListener: null as null | ((user: unknown) => void),
  snapshotListener: null as null | ((snap: unknown) => unknown),
}));

vi.mock("@/lib/firebase/client", () => ({ initPediatristFirebase: () => ({ auth: {}, db: {} }) }));
vi.mock("firebase/auth", () => ({
  multiFactor: () => ({ enrolledFactors: [] }),
  signOut: vi.fn(async () => undefined),
  onIdTokenChanged: (_auth: unknown, cb: (user: unknown) => void) => {
    fb.authListener = cb;
    return () => {};
  },
}));
vi.mock("firebase/firestore", () => ({
  doc: (_db: unknown, ...path: string[]) => path.join("/"),
  getDoc: async () => ({ data: () => ({ requireMfa: false, requireEmailVerified: false }) }),
  onSnapshot: (_ref: unknown, next: (snap: unknown) => unknown) => {
    fb.snapshotListener = next;
    return () => {};
  },
}));

const { ClinicSessionProvider, useClinicSession } = await import("@/lib/auth/ClinicSessionContext");

function Probe() {
  const { phase, session } = useClinicSession();
  const favs = session?.favoriteCalculators.join(",") ?? "-";
  const panels = session
    ? `${Number(session.panelAccess.materials)}${Number(session.panelAccess.calculators)}${Number(session.panelAccess.attendance)}${Number(session.panelAccess.quizzes)}`
    : "-";
  return (
    <>
      <p data-testid="phase">{`${phase}:${session?.fullName ?? "-"}:${favs}`}</p>
      <p data-testid="panels">{panels}</p>
    </>
  );
}

function deferredToken() {
  let resolve!: (v: unknown) => void;
  const promise = new Promise((r) => (resolve = r));
  const token = { authTime: new Date(0).toUTCString(), claims: { role: "user", status: "active" } };
  return { promise, resolve: () => resolve(token) };
}

const profile = (fullName: string, extra: Record<string, unknown> = {}) => ({
  exists: () => true,
  data: () => ({ fullName, title: "Dr.", role: "user", status: "active", email: "a@b.test", ...extra }),
});

describe("ClinicSessionContext (F13.4: async yarış + F16.1: favoriler)", () => {
  it("token beklenirken oturum kapanırsa eski çağrı oturumu 'hazır' olarak geri getirmez", async () => {
    render(
      <ClinicSessionProvider>
        <Probe />
      </ClinicSessionProvider>
    );
    const token = deferredToken();
    const user = { uid: "u1", email: "a@b.test", emailVerified: true, getIdTokenResult: () => token.promise };
    act(() => fb.authListener!(user));
    act(() => {
      void fb.snapshotListener!(profile("Ayşe")); // async dinleyici: tamamlanmasını beklemeden sonraki olay
    });
    act(() => fb.authListener!(null)); // başka sekmede çıkış
    expect(screen.getByTestId("phase").textContent).toBe("signedOut:-:-");

    await act(async () => token.resolve());
    expect(screen.getByTestId("phase").textContent).toBe("signedOut:-:-");
  });

  it("sırasız tamamlanan iki profil görüntüsünden en yenisi kazanır", async () => {
    render(
      <ClinicSessionProvider>
        <Probe />
      </ClinicSessionProvider>
    );
    const tokens = [deferredToken(), deferredToken()];
    let call = 0;
    const user = { uid: "u1", email: "a@b.test", emailVerified: true, getIdTokenResult: () => tokens[call++].promise };
    act(() => fb.authListener!(user));
    act(() => {
      void fb.snapshotListener!(profile("Eski Ad")); // async dinleyici: tamamlanmasını beklemeden sonraki olay
    });
    act(() => {
      void fb.snapshotListener!(profile("Yeni Ad")); // async dinleyici: tamamlanmasını beklemeden sonraki olay
    });

    await act(async () => tokens[1].resolve());
    expect(screen.getByTestId("phase").textContent).toBe("ready:Yeni Ad:");
    await act(async () => tokens[0].resolve());
    expect(screen.getByTestId("phase").textContent).toBe("ready:Yeni Ad:");
  });

  it("favori hesaplayıcılar yoksa [] döner; geçerli kimlikleri korur, tekrarları tekilleştirir ve geçersizleri süzer (F16.1)", async () => {
    render(
      <ClinicSessionProvider>
        <Probe />
      </ClinicSessionProvider>
    );
    const tokens = [deferredToken(), deferredToken()];
    let call = 0;
    const user = { uid: "u1", email: "a@b.test", emailVerified: true, getIdTokenResult: () => tokens[call++].promise };
    act(() => fb.authListener!(user));

    act(() => {
      void fb.snapshotListener!(profile("Dr. Ayşe"));
    });
    await act(async () => tokens[0].resolve());
    expect(screen.getByTestId("phase").textContent).toBe("ready:Dr. Ayşe:");

    act(() => {
      void fb.snapshotListener!(
        profile("Dr. Ayşe", {
          favoriteCalculators: [
            "iv_maintenance_fluid",
            "emekli_id",
            42,
            "iv_maintenance_fluid",
            "bsa_costeff",
            "bsa_haycock",
          ],
        })
      );
    });
    await act(async () => tokens[1].resolve());
    expect(screen.getByTestId("phase").textContent).toBe("ready:Dr. Ayşe:iv_maintenance_fluid,pediatric_bsa");
  });

  it("panelAccess uzman varsayılanını ve yönetici geçersiz kılmasını canlı çözer (D31)", async () => {
    render(
      <ClinicSessionProvider>
        <Probe />
      </ClinicSessionProvider>
    );
    const tokens = [deferredToken(), deferredToken()];
    let call = 0;
    const user = { uid: "u1", email: "a@b.test", emailVerified: true, getIdTokenResult: () => tokens[call++].promise };
    act(() => fb.authListener!(user));

    act(() => {
      void fb.snapshotListener!(profile("Uzm. Zeynep", { title: "Uzm. Dr.", residencyYear: null }));
    });
    await act(async () => tokens[0].resolve());
    expect(screen.getByTestId("panels").textContent).toBe("1100");

    act(() => {
      void fb.snapshotListener!(
        profile("Uzm. Zeynep", {
          title: "Uzm. Dr.",
          residencyYear: null,
          panelAccess: { quizzes: true, materials: false },
        })
      );
    });
    await act(async () => tokens[1].resolve());
    expect(screen.getByTestId("panels").textContent).toBe("0101");
  });
});
