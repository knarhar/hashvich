/**
 * The Privacy page and the visit counter follow one setting in
 * src/data/site.json, so the page never describes a counter that is not on
 * the site, or hides one that is.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { LOCALES } from "../src/i18n/config.ts";
import { t, tEntries } from "../src/i18n/utils.ts";
import { ANALYTICS_ON, SITE, privacyCopyParams } from "../src/lib/site-copy.ts";

describe("privacy page and analytics", () => {
  it("the counter is on only with a GoatCounter code and a start date", () => {
    assert.equal(ANALYTICS_ON, Boolean(SITE.analytics.goatcounter_code));
    if (ANALYTICS_ON) assert.match(String(SITE.analytics.enabled_from), /^\d{4}-\d{2}-\d{2}$/);
  });

  for (const locale of LOCALES) {
    it(`${locale}: both wordings exist and the page renders with no placeholder left`, () => {
      for (const state of ["on", "off"]) {
        assert.ok(t(`pages.privacy.analytics.${state}.text`, locale).length > 0);
        assert.ok(t(`pages.privacy.analytics.${state}.summary`, locale).length > 0);
      }
      const copy = privacyCopyParams(locale);
      assert.ok(!t("pages.privacy.description", locale, copy).includes("{"));
      for (const s of tEntries<{ heading: string; text: string }>("pages.privacy.sections", locale, copy)) {
        assert.ok(!s.text.includes("{"), s.heading);
      }
    });

    it(`${locale}: the page names GoatCounter exactly when the counter is on`, () => {
      const page = JSON.stringify(tEntries("pages.privacy.sections", locale, privacyCopyParams(locale)));
      assert.equal(page.includes("GoatCounter"), ANALYTICS_ON);
    });
  }
});
