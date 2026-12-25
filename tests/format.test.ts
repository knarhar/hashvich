/**
 * Formatting and parsing.
 *
 * These matter because the same functions run on the server and in the
 * browser: if they disagree, a figure visibly changes shape the moment the
 * page becomes interactive.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  formatAmd,
  formatAmount,
  formatInput,
  formatDate,
  formatDecimal,
  formatNumber,
  formatPercent,
  intlLocale,
  parseAmount,
} from "../src/lib/format.ts";
import { LOCALES } from "../src/i18n/config.ts";

describe("formatAmount", () => {
  it("groups thousands in every locale", () => {
    for (const locale of LOCALES) {
      const out = formatAmount(1_125_000, locale);
      // Whatever the separator, the digits must survive in order.
      assert.equal(out.replace(/\D/g, ""), "1125000", `${locale}: ${out}`);
      assert.ok(out.length > 7, `${locale} should group: ${out}`);
    }
  });

  it("rounds away floating-point dust", () => {
    // 10% of 500001 minus 25000 lands on ...0001 in binary floating point.
    assert.equal(formatAmount(25_000.100000000002, "en"), "25,000");
    assert.equal(formatAmount(0, "en"), "0");
  });

  it("never emits a decimal separator", () => {
    for (const locale of LOCALES) {
      assert.ok(!/[.,]\d$/.test(formatAmount(1234.5, locale)));
    }
  });
});

describe("formatAmd", () => {
  it("appends the dram sign", () => {
    for (const locale of LOCALES) {
      assert.match(formatAmd(300_000, locale), /֏$/);
    }
  });
});

describe("formatPercent", () => {
  it("writes whole and fractional rates", () => {
    assert.equal(formatPercent(20, "en"), "20%");
    assert.equal(formatPercent(4.5, "en"), "4.5%");
    // Russian uses a comma as the decimal separator.
    assert.equal(formatPercent(4.5, "ru"), "4,5%");
  });
});

describe("formatDate", () => {
  it("renders an ISO date in each locale without shifting the day", () => {
    for (const locale of LOCALES) {
      const out = formatDate("2026-10-26", locale);
      assert.ok(out.includes("26"), `${locale} lost the day: ${out}`);
      assert.ok(out.includes("2026"), `${locale} lost the year: ${out}`);
    }
  });
});

describe("parseAmount", () => {
  it("reads numbers the way people type them", () => {
    assert.equal(parseAmount("300000"), 300_000);
    assert.equal(parseAmount("300 000"), 300_000);
    assert.equal(parseAmount("300,000"), 300_000);
    assert.equal(parseAmount("300 000 ֏"), 300_000);
    // Non-breaking space, which is what Intl actually emits in ru/hy.
    assert.equal(parseAmount("300 000"), 300_000);
  });

  it("reads decimals with a dot or a comma", () => {
    assert.equal(parseAmount("100.50"), 100.5);
    assert.equal(parseAmount("100,5"), 100.5);
    assert.equal(parseAmount("15000.00"), 15_000);
    assert.equal(parseAmount("300000,00"), 300_000);
    assert.equal(parseAmount("2.0"), 2);
    assert.equal(parseAmount("0,125"), 0.125);
    assert.equal(parseAmount(".5"), 0.5);
    assert.equal(parseAmount("100."), 100);
  });

  it("tells thousands from decimals in pasted prices", () => {
    assert.equal(parseAmount("15.000"), 15_000);
    assert.equal(parseAmount("$1,234.56"), 1_234.56);
    assert.equal(parseAmount("1.234,56 €"), 1_234.56);
    assert.equal(parseAmount("1,234,567"), 1_234_567);
    assert.equal(parseAmount("12 345,67 р."), 12_345.67);
    assert.equal(parseAmount("руб. 500"), 500);
    assert.equal(parseAmount("2000 cm3"), 2_000);
  });

  it("round-trips what formatInput produces", () => {
    for (const locale of LOCALES) {
      for (const value of [0, 0.05, 100.5, 1_234.56, 15_000, 1_125_000.99]) {
        assert.equal(parseAmount(formatInput(value, locale, true)), value, `${locale} ${value}`);
      }
      assert.equal(parseAmount(formatInput(300_000.4, locale, false)), 300_000);
    }
  });

  it("returns null when there is nothing to read", () => {
    assert.equal(parseAmount(""), null);
    assert.equal(parseAmount("֏"), null);
    assert.equal(parseAmount("abc"), null);
  });

  it("round-trips what formatAmount produces", () => {
    for (const locale of LOCALES) {
      for (const value of [0, 1_000, 300_000, 1_125_000, 9_999_999]) {
        assert.equal(
          parseAmount(formatAmount(value, locale)),
          value,
          `${locale} failed to round-trip ${value}`,
        );
      }
    }
  });
});

describe("intlLocale", () => {
  it("maps every site locale to a full BCP-47 tag", () => {
    for (const locale of LOCALES) {
      assert.match(intlLocale(locale), /^[a-z]{2}-[A-Z]{2}$/);
    }
  });
});

describe("formatDecimal", () => {
  // Node carries full ICU data, so its Intl is the reference the pages are
  // rendered with. formatDecimal must match it without needing that data.
  const VALUES = [0, 7, 1234, 12345, 1_125_000, 9_792_255, 384.0123, 4.3064, 0.002771, -1234.5, 26.9];
  const OPTIONS: Intl.NumberFormatOptions[] = [
    {},
    { maximumFractionDigits: 0 },
    { maximumFractionDigits: 4 },
    { minimumFractionDigits: 2, maximumFractionDigits: 2 },
    { maximumSignificantDigits: 4 },
  ];

  it("matches full ICU in every locale", () => {
    for (const locale of LOCALES) {
      for (const value of VALUES) {
        for (const options of OPTIONS) {
          const expected = new Intl.NumberFormat(intlLocale(locale), options).format(value);
          assert.equal(formatDecimal(value, locale, options), expected, `${locale} ${value} ${JSON.stringify(options)}`);
        }
      }
    }
  });

  it("does not depend on the browser having Armenian locale data", () => {
    // Chrome has no hy data and treats hy-AM as en-US. Simulate that.
    const Real = Intl.NumberFormat;
    const Fallback = function (locales?: string | string[], options?: Intl.NumberFormatOptions) {
      const tag = Array.isArray(locales) ? locales[0] : locales;
      return new Real(tag === "hy-AM" ? "en-US" : tag, options);
    } as unknown as typeof Intl.NumberFormat;
    const before = formatAmount(9_792_255, "hy");
    Intl.NumberFormat = Fallback;
    try {
      assert.equal(formatAmount(9_792_255, "hy"), before);
      assert.equal(formatAmount(9_792_255, "hy"), "9\u00a0792\u00a0255");
      assert.equal(formatAmount(2000, "hy"), "2000");
      assert.equal(formatNumber(384.01, "hy", 2), "384,01");
    } finally {
      Intl.NumberFormat = Real;
    }
  });
});
