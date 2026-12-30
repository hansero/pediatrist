"use client";

import { useId, useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { cx } from "@/components/ui/cx";
import type { CalculatorDefinition, InputFieldDef, InputFieldGroup, RawInputValues } from "@/lib/pediatrics";

export interface CalculatorInputFormProps {
  tool: CalculatorDefinition;
  rawValues: RawInputValues;
  touched: Record<string, boolean>;
  fieldErrors: Record<string, string>;
  formError?: string;
  onChangeValue: (fieldId: string, raw: string) => void;
  onChangeUnit: (fieldId: string, unitId: string) => void;
  onBlurField: (fieldId: string) => void;
  onReset: () => void;
}

type FormBlock =
  { kind: "single"; field: InputFieldDef } | { kind: "group"; group: InputFieldGroup; fields: InputFieldDef[] };

function groupVisibleFields(fields: InputFieldDef[]): FormBlock[] {
  const blocks: FormBlock[] = [];
  for (const field of fields) {
    const group = field.group;
    if (!group) {
      blocks.push({ kind: "single", field });
      continue;
    }
    const last = blocks[blocks.length - 1];
    if (last && last.kind === "group" && last.group.id === group.id) {
      last.fields.push(field);
    } else {
      blocks.push({ kind: "group", group, fields: [field] });
    }
  }
  return blocks;
}

function isFieldPopulated(field: InputFieldDef, rawValues: RawInputValues): boolean {
  const raw = (rawValues[field.id]?.raw ?? "").trim();
  if (!raw) return false;
  if (field.kind === "number" || field.kind === "select" || field.kind === "segmented") {
    if (field.defaultValue !== undefined && raw === field.defaultValue) return false;
  }
  return true;
}

/**
 * Girdi Ekranı (F16.3): `InputFieldDef` tanımından form üretir; Türkçe virgül/nokta kabulü,
 * alan içi birim anahtarı, kompakt alan grupları ve erişilebilir `<fieldset>`/`<legend>` skor grupları sunar.
 */
export function CalculatorInputForm({
  tool,
  rawValues,
  touched,
  fieldErrors,
  formError,
  onChangeValue,
  onChangeUnit,
  onBlurField,
  onReset,
}: CalculatorInputFormProps) {
  const baseId = useId();
  const [groupOpenOverrides, setGroupOpenOverrides] = useState<Record<string, boolean>>({});
  const visibleFields = tool.inputs.filter((field) => !field.visibleWhen || field.visibleWhen(rawValues));
  const blocks = groupVisibleFields(visibleFields);

  function renderField(field: InputFieldDef, renderOptions?: { hideStaticUnit?: boolean }) {
    const entry = rawValues[field.id] ?? { raw: "" };
    const hasValue = entry.raw.trim() !== "";
    const error =
      Boolean(fieldErrors[field.id]) && (Boolean(touched[field.id]) || hasValue) ? fieldErrors[field.id] : undefined;

    if (field.kind === "number") {
      const activeUnitId = entry.unitId ?? field.defaultUnitId ?? field.units?.[0]?.id;
      const hasMultiUnit = Boolean(field.units && field.units.length > 1);
      return (
        <Field
          key={field.id}
          label={field.label}
          hint={field.hint}
          error={error}
          required={field.required}
          className={field.fullWidth ? "calc-field-span-full" : undefined}
        >
          {(p) => (
            <div className="calc-input-row">
              <input
                {...p}
                type="text"
                inputMode={field.integerOnly ? "numeric" : "decimal"}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder={field.placeholder}
                className="form-input calc-mono-input"
                value={entry.raw}
                onChange={(e) => onChangeValue(field.id, e.target.value)}
                onBlur={() => onBlurField(field.id)}
              />
              {hasMultiUnit ? (
                <div className="calc-unit-switch" role="group" aria-label={`${field.label} birimi`}>
                  {field.units!.map((unit) => {
                    const selected = activeUnitId === unit.id;
                    return (
                      <button
                        key={unit.id}
                        type="button"
                        className={cx("calc-unit-btn", selected && "active")}
                        aria-pressed={selected}
                        onClick={() => onChangeUnit(field.id, unit.id)}
                      >
                        {unit.label}
                      </button>
                    );
                  })}
                </div>
              ) : (
                !renderOptions?.hideStaticUnit && (
                  <span className="calc-unit-static">{field.units?.[0]?.label ?? field.canonicalUnit}</span>
                )
              )}
            </div>
          )}
        </Field>
      );
    }

    if (field.kind === "date") {
      return (
        <Field
          key={field.id}
          label={field.label}
          hint={field.hint}
          error={error}
          required={field.required}
          className={field.fullWidth ? "calc-field-span-full" : undefined}
        >
          {(p) => (
            <input
              {...p}
              type="date"
              className="form-input"
              value={entry.raw}
              onChange={(e) => onChangeValue(field.id, e.target.value)}
              onBlur={() => onBlurField(field.id)}
            />
          )}
        </Field>
      );
    }

    if (field.kind === "select") {
      const options = field.optionsFor ? field.optionsFor(rawValues) : field.options;
      const hasDefault = Boolean(field.required && field.defaultValue);
      return (
        <Field
          key={field.id}
          label={field.label}
          hint={field.hint}
          error={error}
          required={field.required}
          className={field.fullWidth ? "calc-field-span-full" : undefined}
        >
          {(p) => (
            <select
              {...p}
              className="form-select"
              value={entry.raw}
              onChange={(e) => onChangeValue(field.id, e.target.value)}
              onBlur={() => onBlurField(field.id)}
            >
              {!hasDefault && <option value="">Seçiniz…</option>}
              {options.map((opt) => {
                const isDefault = Boolean(field.defaultValue && opt.value === field.defaultValue);
                const alreadyTagged = /önerilen|önerisi|1\. tercih|varsayılan/i.test(opt.label);
                const optionLabel = isDefault && !alreadyTagged ? `${opt.label} (varsayılan)` : opt.label;
                return (
                  <option key={opt.value} value={opt.value}>
                    {optionLabel}
                  </option>
                );
              })}
            </select>
          )}
        </Field>
      );
    }

    // O-01 & O-12: Segmented skor grupları `<fieldset>` + `<legend>` ile bağlanır.
    const options = field.optionsFor ? field.optionsFor(rawValues) : field.options;
    const hintId = field.hint ? `${baseId}-${field.id}-hint` : undefined;
    const errId = error ? `${baseId}-${field.id}-err` : undefined;
    const describedBy = [hintId, errId].filter(Boolean).join(" ") || undefined;

    return (
      <fieldset
        key={field.id}
        className="calc-segmented-fieldset"
        aria-describedby={describedBy}
        aria-invalid={error ? "true" : undefined}
      >
        <legend className="form-label">
          {field.label}
          {field.required && (
            <span className="ui-required" aria-hidden="true">
              {" "}
              *
            </span>
          )}
        </legend>

        {field.required ? (
          <div className="calc-segmented-grid">
            {options.map((opt) => {
              const checked = entry.raw === opt.value;
              return (
                <label key={opt.value} className={cx("calc-seg-option", checked && "active")}>
                  <input
                    type="radio"
                    className="sr-only"
                    name={`${baseId}-${field.id}`}
                    value={opt.value}
                    checked={checked}
                    required
                    onChange={() => onChangeValue(field.id, opt.value)}
                    onBlur={() => onBlurField(field.id)}
                  />
                  <span>{opt.label}</span>
                </label>
              );
            })}
          </div>
        ) : (
          <div className="calc-segmented-row" role="group" aria-label={field.label}>
            {options.map((opt) => {
              const pressed = entry.raw === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  className={cx("calc-seg-btn", pressed && "active")}
                  aria-pressed={pressed}
                  onClick={() => onChangeValue(field.id, pressed ? "" : opt.value)}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}

        {field.hint && (
          <p id={hintId} className="ui-field-hint">
            {field.hint}
          </p>
        )}
        {error && (
          <p id={errId} className="ui-field-error">
            {error}
          </p>
        )}
      </fieldset>
    );
  }

  return (
    <Card
      title="Girdi parametreleri"
      headingLevel={3}
      actions={
        <Button size="sm" variant="secondary" onClick={onReset}>
          Girdileri temizle
        </Button>
      }
    >
      <div className="calc-form-stack">
        {formError && <Alert tone="critical">{formError}</Alert>}
        {blocks.map((block) => {
          if (block.kind === "single") {
            return renderField(block.field);
          }
          const { group, fields } = block;
          const groupTitle = `${group.label}${group.sharedUnit ? ` (${group.sharedUnit})` : ""}`;
          const gridContent = (
            <div className={cx("calc-field-group-grid", group.columns === 3 ? "cols-3" : "cols-2")}>
              {fields.map((field) =>
                renderField(field, {
                  hideStaticUnit: Boolean(
                    group.sharedUnit &&
                    field.kind === "number" &&
                    (!field.units || field.units.length <= 1) &&
                    field.canonicalUnit === group.sharedUnit
                  ),
                })
              )}
            </div>
          );

          if (group.collapsible) {
            const filledCount = fields.filter((f) => isFieldPopulated(f, rawValues)).length;
            const hasGroupError = fields.some((f) => {
              const hasVal = (rawValues[f.id]?.raw ?? "").trim() !== "";
              return Boolean(fieldErrors[f.id]) && (Boolean(touched[f.id]) || hasVal);
            });
            const isOpen =
              hasGroupError || (groupOpenOverrides[group.id] ?? (!group.defaultCollapsed || filledCount > 0));

            return (
              <details key={`group-${group.id}`} className="calc-field-group-details" open={isOpen}>
                <summary
                  className="calc-field-group-summary"
                  onClick={(e) => {
                    e.preventDefault();
                    setGroupOpenOverrides((prev) => ({ ...prev, [group.id]: !isOpen }));
                  }}
                >
                  <span>{groupTitle}</span>
                  {filledCount > 0 && <span className="calc-group-badge">{filledCount} değer</span>}
                </summary>
                <fieldset className="calc-field-group calc-field-group-inner">
                  <legend className="sr-only">{groupTitle}</legend>
                  {gridContent}
                </fieldset>
              </details>
            );
          }

          return (
            <fieldset key={`group-${group.id}`} className="calc-field-group">
              <legend className="calc-field-group-legend">{groupTitle}</legend>
              {gridContent}
            </fieldset>
          );
        })}
      </div>
    </Card>
  );
}
