/**
 * Browser helpers shared by every calculator island.
 *
 * Each island finds its CalcShell by name, reads the serialised parameters,
 * reads its inputs and writes a RenderedBreakdown into the ResultPanel. The
 * arithmetic itself stays in each calculator's pure core module.
 */

import type { RenderedBreakdown } from "../lib/breakdown.ts";
import { formatInput, parseAmount } from "../lib/format.ts";
import type { Locale } from "../i18n/config.ts";

/** Run `setup` once for every island of this name on the page. */
export function mountIslands<Config>(
  name: string,
  setup: (root: HTMLElement, config: Config) => void,
): void {
  for (const root of document.querySelectorAll<HTMLElement>(`[data-calculator="${name}"]`)) {
    const configEl = root.querySelector<HTMLScriptElement>("[data-calc-config]");
    if (!configEl?.textContent) continue;
    const config = JSON.parse(configEl.textContent) as Config & { locale: Locale };
    // Results update as you type; Enter must not submit the form and reload.
    root.querySelector("form")?.addEventListener("submit", (e) => e.preventDefault());
    setup(root, config);
    keepAcrossLanguages(root, name, config.locale);
  }
}

type Control = HTMLInputElement | HTMLSelectElement;

/**
 * Carry the visitor's values over when they switch language. They are kept
 * in this tab's sessionStorage for the one page load, then removed; nothing
 * leaves the browser. Untouched forms are not carried, because a language
 * may have its own starting values. Amounts travel as plain numbers, since
 * each language writes them differently.
 */
function keepAcrossLanguages(root: HTMLElement, name: string, locale: Locale): void {
  const key = `hashvich:${name}`;
  const controls = [...root.querySelectorAll<Control>("[data-input]")];
  let touched = false;
  onAnyInput(root, () => (touched = true));

  document.querySelector(".lang")?.addEventListener("click", (e) => {
    if (!touched || !(e.target as HTMLElement).closest("a")) return;
    const values = controls.map((el) => [
      el.dataset.input,
      el instanceof HTMLInputElement && el.type === "checkbox"
        ? el.checked
        : el.dataset.amount
          ? parseAmount(el.value)
          : el.value,
    ]);
    try {
      sessionStorage.setItem(key, JSON.stringify(Object.fromEntries(values)));
    } catch {
      // Storage is blocked: the new page starts from its own values.
    }
  });

  try {
    const saved = sessionStorage.getItem(key);
    if (!saved) return;
    sessionStorage.removeItem(key);
    const values = JSON.parse(saved) as Record<string, string | number | boolean | null>;
    for (const el of controls) {
      const value = values[el.dataset.input!];
      if (value === undefined || value === null) continue;
      if (typeof value === "boolean") (el as HTMLInputElement).checked = value;
      else if (typeof value === "number") {
        el.value = formatInput(value, locale, el.dataset.amount === "decimal");
      } else el.value = value;
    }
    root.querySelector("form")!.dispatchEvent(new Event("change", { bubbles: true }));
  } catch {
    // Same as above.
  }
}

/** Set a select from code; the event refreshes its dropdown and the result. */
export function setSelect(select: HTMLSelectElement, value: string): void {
  select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

/** The control registered under `[data-input="name"]`. */
export function inputOf<T extends HTMLElement = HTMLInputElement>(
  root: HTMLElement,
  name: string,
): T {
  const el = root.querySelector<T>(`[data-input="${name}"]`);
  if (!el) throw new Error(`Calculator input "${name}" is missing`);
  return el;
}

/**
 * Read an amount field, keeping the last good number so clearing the field
 * does not show NaN. Also regroups the typed number on blur ("300000" becomes
 * "300 000"), but never while typing: regrouping mid-entry moves the caret.
 * A field left empty gets the number back that the result still uses.
 */
export function amountReader(input: HTMLInputElement, locale: Locale): () => number {
  const decimals = input.dataset.amount === "decimal";
  // Rounded the way the field shows it, so the result matches what is read.
  const read = () => {
    const value = parseAmount(input.value);
    return value === null ? null : decimals ? Math.round(value * 100) / 100 : Math.round(value);
  };
  let last = read() ?? 0;
  input.addEventListener("blur", () => {
    input.value = formatInput(read() ?? last, locale, decimals);
  });
  return () => {
    const parsed = read();
    if (parsed !== null) last = parsed;
    return last;
  };
}

/** Recalculate whenever any control inside the island changes. */
export function onAnyInput(root: HTMLElement, update: () => void): void {
  root.addEventListener("input", update);
  root.addEventListener("change", update);
}

/** Shown in place of a figure that would mislead. */
export interface Blocked {
  title: string;
  reason: string;
  /** A way out, if there is one. */
  action?: { label: string; run: () => void };
}

/** Replace the figure with the reason there is none; `null` brings it back. */
export function applyBlocked(root: HTMLElement, blocked: Blocked | null): void {
  const panel = root.querySelector<HTMLElement>(".result")!;
  const button = panel.querySelector<HTMLButtonElement>("[data-result-action]")!;
  panel.toggleAttribute("data-blocked", blocked !== null);
  button.hidden = !blocked?.action;
  if (!blocked) return;
  panel.querySelector("[data-result]")!.textContent = blocked.title;
  const warning = panel.querySelector<HTMLElement>("[data-warning]")!;
  warning.textContent = blocked.reason;
  warning.hidden = false;
  if (blocked.action) {
    button.textContent = blocked.action.label;
    button.onclick = blocked.action.run;
  }
}

/** Write a rendered result into the ResultPanel inside `root`. */
export function applyBreakdown(
  root: HTMLElement,
  view: RenderedBreakdown,
  warning: string | null = null,
): void {
  applyBlocked(root, null);
  const set = (selector: string, text: string) => {
    const el = root.querySelector(selector);
    if (el) el.textContent = text;
  };

  set("[data-result]", view.result);
  set("[data-base]", view.base);
  set("[data-total]", view.total);
  set("[data-effective]", view.effectiveRate);

  const warningEl = root.querySelector<HTMLElement>("[data-warning]");
  if (warningEl) {
    warningEl.textContent = warning ?? "";
    warningEl.hidden = !warning;
  }

  // Lines may come back in a new order (a ranking): move each row to its
  // place, keeping the total row last.
  const totalRow = root.querySelector(".total");
  const shown = new Set(view.lines.map((line) => line.key));
  for (const row of root.querySelectorAll<HTMLElement>("[data-line]")) {
    row.hidden = !shown.has(row.dataset.line!);
  }
  for (const line of view.lines) {
    const row = root.querySelector<HTMLElement>(`[data-line="${line.key}"]`);
    if (!row) continue;
    row.parentElement!.insertBefore(row, totalRow);
    const value = row.querySelector("[data-value]")!;
    value.textContent = line.amount;
    value.classList.toggle("zero", line.amount === "—");
    const formula = row.querySelector("[data-formula]")!;
    formula.textContent = line.formula;
    if (line.note) {
      const note = document.createElement("span");
      note.className = "note";
      note.textContent = line.note;
      formula.appendChild(note);
    }
  }
}
