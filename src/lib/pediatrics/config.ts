"use client";

import { collection, onSnapshot, type Timestamp } from "firebase/firestore";
import { resolveCalculatorId } from "@shared/constants";
import { COLLECTIONS } from "@shared/types";
import { useFirestoreSnapshot, type LiveState } from "@/hooks/useFirestoreSnapshot";
import { initPediatristFirebase } from "@/lib/firebase/client";

/** Kliniğin protokol notu (F7.4): `calculators_config/{id}`; etkin üyeler okur, yalnızca callable yazar. */
export interface CalculatorNote {
  protocolNote: string;
  updatedByName: string;
  updatedAtMs: number | null;
}

export function useCalculatorNotes(): LiveState<Map<string, CalculatorNote>> {
  return useFirestoreSnapshot<Map<string, CalculatorNote>>((onData, onError) => {
    const db = initPediatristFirebase()?.db;
    if (!db) return null;
    return onSnapshot(
      collection(db, COLLECTIONS.calculatorsConfig),
      (snap) => {
        const canonical = new Map<string, CalculatorNote>();
        const legacyFallback = new Map<string, CalculatorNote>();

        for (const d of snap.docs) {
          const v = d.data();
          const at = v.updatedAt as Timestamp | undefined;
          const note: CalculatorNote = {
            protocolNote: String(v.protocolNote ?? ""),
            updatedByName: String(v.updatedByName ?? ""),
            updatedAtMs: at && typeof at.toMillis === "function" ? at.toMillis() : null,
          };
          const resolvedId = resolveCalculatorId(d.id);
          if (!resolvedId) continue;

          if (resolvedId === d.id) {
            canonical.set(resolvedId, note);
          } else {
            const existing = legacyFallback.get(resolvedId);
            if (!existing || (note.updatedAtMs ?? 0) > (existing.updatedAtMs ?? 0)) {
              legacyFallback.set(resolvedId, note);
            }
          }
        }

        const merged = new Map<string, CalculatorNote>(legacyFallback);
        for (const [id, note] of canonical) {
          merged.set(id, note);
        }
        onData(merged);
      },
      onError
    );
  }, []);
}
