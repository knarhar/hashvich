/**
 * Locale-aware number formatting.
 *
 * Kept separate from the calculation so the arithmetic stays pure and the
 * formatting can be tested on its own. The same `Intl` locale tags are used
 * on the server and in the browser, so a server-rendered figure and one
 * recalculated client-side are formatted identically.
 */

import type { Locale } from "../i18n/config.ts";

/** Intl locale tag per site locale. */
const INTL_LOCALE: Record<Locale, string> = {
  ru: "ru-RU",
  hy: "hy-AM",
  en: "en-US",
};

export function intlLocale(locale: Locale): string {
  return INTL_LOCALE[locale];
}

/**
 * How each locale writes a number, as full ICU data has it (Node, which
 * renders the pages). `minGrouping` is CLDR's minimum grouping digits:
 * Armenian leaves four-digit numbers ungrouped ("2000", "12 345").
 *
 * Written out rather than read from Intl because browsers do not all carry
 * the same locale data: Chrome ships without Armenian, so Intl in Chrome
 * formats hy-AM as en-US ("9,792,255" instead of "9 792 255"). Every
 * locale's digits come from en-US Intl, which every browser has, and the
 * separators from here, so server and browser output match.
 * tests/format.test.ts checks this table against Node's Intl.
 */
const NUMBER_STYLE: Record<Locale, { group: string; decimal: string; minGrouping: number }> = {
  ru: { group: "\u00a0", decimal: ",", minGrouping: 1 },
  hy: { group: "\u00a0", decimal: ",", minGrouping: 2 },
  en: { group: ",", decimal: ".", minGrouping: 1 },
};

/** Intl.NumberFormat for the locale, the same in every browser. */
export function formatDecimal(
  value: number,
  locale: Locale,
  options: Intl.NumberFormatOptions = {},
): string {
  const style = NUMBER_STYLE[locale];
  const parts = new Intl.NumberFormat("en-US", options).formatToParts(value);
  const intDigits = parts
    .filter((part) => part.type === "integer")
    .reduce((n, part) => n + part.value.length, 0);
  const group = intDigits >= 3 + style.minGrouping ? style.group : "";
  return parts
    .map((part) =>
      part.type === "group" ? group : part.type === "decimal" ? style.decimal : part.value,
    )
    .join("");
}

/**
 * A plain grouped integer, e.g. 1125000 -> "1 125 000" (ru/hy) or
 * "1,125,000" (en). Fractions are rounded away: Armenian payroll amounts in
 * this calculator are whole drams, and a stray ".0000001" from floating point
 * should never reach a reader.
 */
export function formatAmount(value: number, locale: Locale): string {
  return formatDecimal(Math.round(value), locale, { maximumFractionDigits: 0 });
}

/** A number with up to `fractionDigits` decimals, e.g. 404.11 -> "404,11". */
export function formatNumber(value: number, locale: Locale, fractionDigits: number): string {
  return formatDecimal(value, locale, { maximumFractionDigits: fractionDigits });
}

/**
 * An amount with the dram sign, e.g. "219 200 ֏".
 *
 * The sign is appended rather than using `style: "currency"`, because the
 * AMD currency format differs across these locales in ways that make columns
 * of figures hard to compare.
 */
export function formatAmd(value: number, locale: Locale): string {
  return `${formatAmount(value, locale)} ֏`;
}

/** A percentage written the way the locale writes it, e.g. "20%" or "4,5%". */
export function formatPercent(value: number, locale: Locale): string {
  return formatDecimal(value, locale, { maximumFractionDigits: 2 }) + "%";
}

/** An ISO date rendered long, e.g. "26 октября 2026 г.". */
export function formatDate(iso: string, locale: Locale): string {
  const date = new Date(`${iso}T00:00:00Z`);
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

/**
 * Read a number the way a person typed it: "300 000", "300,000", "300000 ֏".
 * Returns null when nothing numeric is left, so callers can keep the previous
 * value rather than showing NaN.
 */
export function parseAmount(input: string): number | null {
  const digits = input.replace(/[^\d]/g, "");
  if (digits === "") return null;
  const value = Number(digits);
  return Number.isFinite(value) ? value : null;
}
