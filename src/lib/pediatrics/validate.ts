import type { CanonicalInputs, InputFieldDef, RawInputValues, ValidationResult } from "./types";
import { formatTrClean, parseDecimalInput, parseIsoDateUtc } from "./units";

const BOUND_EPSILON = 1e-9;

export type ExtraValidator = (
  canonical: CanonicalInputs,
  raw: RawInputValues
) => { fieldErrors?: Record<string, string>; formError?: string; incomplete?: string } | null;

/**
 * `InputFieldDef` bildirimsel tanımlarından tek genel doğrulayıcı üretir (`O-09`).
 * Sert sınır aşımında mesajı kullanıcının seçtiği aktif birimde gösterir.
 */
export function validateInputs(fields: InputFieldDef[], raw: RawInputValues, extra?: ExtraValidator): ValidationResult {
  const canonical: CanonicalInputs = {};
  const fieldErrors: Record<string, string> = {};

  for (const field of fields) {
    if (field.visibleWhen && !field.visibleWhen(raw)) {
      canonical[field.id] = null;
      continue;
    }

    const entry = raw[field.id];
    const valueRaw = entry?.raw?.trim() ?? "";

    if (field.kind === "number") {
      if (!valueRaw) {
        if (field.required) fieldErrors[field.id] = `${field.label} girilmelidir.`;
        else canonical[field.id] = null;
        continue;
      }

      const parsed = parseDecimalInput(valueRaw);
      if (parsed === null) {
        fieldErrors[field.id] = "Geçerli bir sayı girin.";
        continue;
      }

      if (field.integerOnly && !Number.isInteger(parsed)) {
        fieldErrors[field.id] = "Tam sayı girilmelidir.";
        continue;
      }

      let activeUnit = field.units?.[0];
      if (field.units && field.units.length > 0) {
        const requestedUnitId = entry?.unitId ?? field.defaultUnitId ?? field.units[0].id;
        const found = field.units.find((u) => u.id === requestedUnitId);
        if (!found) {
          fieldErrors[field.id] = "Geçersiz birim seçimi.";
          continue;
        }
        activeUnit = found;
      }

      let canonicalValue = activeUnit ? activeUnit.toCanonical(parsed) : parsed;
      const unitLabel = activeUnit?.label ?? field.canonicalUnit;
      const formatBound = (bound: number) =>
        formatTrClean(activeUnit?.fromCanonical ? activeUnit.fromCanonical(bound) : bound, 2);

      if (field.hardMin !== undefined) {
        if (field.exclusiveMin) {
          if (canonicalValue <= field.hardMin) {
            fieldErrors[field.id] =
              `${field.label} ${formatBound(field.hardMin)} ${unitLabel} değerinden büyük olmalıdır.`;
            continue;
          }
        } else if (canonicalValue < field.hardMin - BOUND_EPSILON) {
          fieldErrors[field.id] = `${field.label} en az ${formatBound(field.hardMin)} ${unitLabel} olmalıdır.`;
          continue;
        } else if (canonicalValue < field.hardMin) {
          canonicalValue = field.hardMin;
        }
      }

      if (field.hardMax !== undefined) {
        if (canonicalValue > field.hardMax + BOUND_EPSILON) {
          fieldErrors[field.id] = `${field.label} en fazla ${formatBound(field.hardMax)} ${unitLabel} olabilir.`;
          continue;
        }
        if (canonicalValue > field.hardMax) {
          canonicalValue = field.hardMax;
        }
      }

      canonical[field.id] = canonicalValue;
      continue;
    }

    if (field.kind === "select" || field.kind === "segmented") {
      if (!valueRaw) {
        if (field.required) fieldErrors[field.id] = `${field.label} seçilmelidir.`;
        else canonical[field.id] = null;
        continue;
      }

      const options = field.optionsFor ? field.optionsFor(raw) : field.options;
      if (!options.some((o) => o.value === valueRaw)) {
        fieldErrors[field.id] = "Geçersiz seçim.";
        continue;
      }
      canonical[field.id] = valueRaw;
      continue;
    }

    if (field.kind === "date") {
      if (!valueRaw) {
        if (field.required) fieldErrors[field.id] = `${field.label} girilmelidir.`;
        else canonical[field.id] = null;
        continue;
      }
      if (!parseIsoDateUtc(valueRaw)) {
        fieldErrors[field.id] = "Geçerli bir tarih girin.";
        continue;
      }
      canonical[field.id] = valueRaw;
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, fieldErrors };
  }

  if (extra) {
    const extraResult = extra(canonical, raw);
    if (
      extraResult &&
      (extraResult.formError ||
        extraResult.incomplete ||
        (extraResult.fieldErrors && Object.keys(extraResult.fieldErrors).length > 0))
    ) {
      return {
        ok: false,
        fieldErrors: extraResult.fieldErrors ?? {},
        ...(extraResult.formError ? { formError: extraResult.formError } : {}),
        ...(extraResult.incomplete ? { incomplete: extraResult.incomplete } : {}),
      };
    }
  }

  return { ok: true, canonical };
}
