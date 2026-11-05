/**
 * Guards on /llms.txt: it lists every built calculator in every locale and
 * every published data file, with absolute URLs.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { LOCALES } from "../src/i18n/config.ts";
import { pathFor, routesOfKind } from "../src/i18n/routes.ts";
import { OPEN_DATA, buildLlmsTxt, dataPath } from "../src/lib/llms.ts";

const SITE = "https://example.com";
const text = buildLlmsTxt(SITE);

describe("llms.txt", () => {
  it("starts with the site name as its only H1", () => {
    assert.match(text, /^# Hashvich\n/);
    assert.equal(text.match(/^# /gm)?.length, 1);
  });

  it("links every calculator in every locale", () => {
    for (const route of routesOfKind("calculator")) {
      for (const locale of LOCALES) {
        assert.ok(text.includes(`(${SITE}${pathFor(route.key, locale)})`), route.key);
      }
    }
  });

  it("links every data file", () => {
    for (const file of OPEN_DATA) {
      assert.ok(text.includes(`(${SITE}${dataPath(file.name)})`), file.name);
    }
  });

  it("states the CBA rate date and the dollar rate", () => {
    assert.match(text, /## Central Bank of Armenia rates on \d{4}-\d{2}-\d{2}/);
    assert.match(text, /- 1 USD = [\d.]+ AMD/);
  });
});
