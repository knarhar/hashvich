/**
 * /llms.txt and the open data files it points to.
 *
 * llms.txt (https://llmstxt.org/) is a plain Markdown index for AI assistants:
 * what the site is, which pages to read, and where the raw data lives. The
 * site is static, so instead of an API it publishes the same sourced JSON the
 * calculators are built from, at /data/<name>.json. Both are regenerated on
 * every build, so the CBA rates in them are those of the latest deploy.
 *
 * The text is English only: it is read by machines, and English is the
 * language they handle best. The pages it links to exist in all locales.
 */

import salaryTax from "../data/salary-tax.json" with { type: "json" };
import carCustoms from "../data/car-customs.json" with { type: "json" };
import fxAndFees from "../data/fx-and-fees.json" with { type: "json" };
import cbaLatest from "../data/cba-latest.json" with { type: "json" };
import bankRatesLatest from "../data/bank-rates-latest.json" with { type: "json" };
import { LOCALES, LOCALE_LABEL } from "../i18n/config.ts";
import { BASE_PATH, pathFor, routesOfKind } from "../i18n/routes.ts";
import { t } from "../i18n/utils.ts";
import { absoluteUrl } from "./seo.ts";
import { CBA_LATEST } from "./cba-rates.ts";

export interface OpenDataFile {
  /** File name without extension: served at /data/<name>.json. */
  name: string;
  /** What the file holds, taken from the file itself. */
  about: string;
  data: unknown;
}

/** Every data file published under /data/. site.json is site config, not data. */
export const OPEN_DATA: OpenDataFile[] = [
  { name: "salary-tax", about: salaryTax._readme.purpose, data: salaryTax },
  { name: "car-customs", about: carCustoms._readme.purpose, data: carCustoms },
  { name: "fx-and-fees", about: fxAndFees._readme.purpose, data: fxAndFees },
  {
    name: "cba-rates",
    about: `Official exchange rates from ${cbaLatest.source_name}, refreshed twice a day. \`rate\` is AMD per \`amount\` units.`,
    data: cbaLatest,
  },
  {
    name: "bank-rates",
    about: "Armenian banks' own cash and non-cash buy/sell rates for USD, EUR and RUB, read from each bank's public rates page twice a day, with the margin against the CBA rate. Banks not listed fall back to the snapshot in fx-and-fees.json.",
    data: bankRatesLatest,
  },
];

export function dataPath(name: string): string {
  return `${BASE_PATH}data/${name}.json`;
}

/** Rates shown inline, so a quick answer needs no second fetch. */
const HEADLINE_CURRENCIES = ["USD", "EUR", "RUB", "GBP"];

export function buildLlmsTxt(site: URL | string): string {
  const url = (path: string) => absoluteUrl(site, path);
  // Data files are files, not pages: no trailing slash.
  const fileUrl = (path: string) => new URL(path, site).href;
  const en = (key: string) => t(key, "en");

  const calculators = routesOfKind("calculator").map((route) => {
    const others = LOCALES.filter((l) => l !== "en")
      .map((l) => `[${LOCALE_LABEL[l]}](${url(pathFor(route.key, l))})`)
      .join(", ");
    return `- [${en(`calculators.${route.key}.name`)}](${url(pathFor(route.key, "en"))}): ${en(`calculators.${route.key}.summary`)} Also in ${others}.`;
  });

  const data = OPEN_DATA.map(
    (file) => `- [${file.name}.json](${fileUrl(dataPath(file.name))}): ${file.about}`,
  );

  const rates = HEADLINE_CURRENCIES.filter((iso) => iso in CBA_LATEST.amdPer).map(
    (iso) => `- 1 ${iso} = ${CBA_LATEST.amdPer[iso]} AMD`,
  );

  return [
    `# ${en("site.name")}`,
    "",
    `> ${en("pages.home.intro")}`,
    "",
    en("pages.home.aboutText"),
    "",
    "Pages are in Russian (/ru/), Armenian (/hy/) and English (/en/). Every calculator page explains its formula, shows worked examples and lists its sources with the date they were checked. The results are advisory, not tax or customs advice.",
    "",
    "## Calculators",
    "",
    ...calculators,
    "",
    "## Data",
    "",
    "The sourced data the calculators are built from. Every value carries its source URL, an original-language quote, the date it takes effect and the date it was last checked. Values marked `unsure` or `conflict` are explained in the file's `_open_questions`.",
    "",
    ...data,
    "",
    `## Central Bank of Armenia rates on ${CBA_LATEST.date}`,
    "",
    ...rates,
    "",
    "## Optional",
    "",
    `- [${en("pages.methodology.breadcrumb")}](${url(pathFor("methodology", "en"))}): ${en("pages.methodology.summary")}`,
    `- [${en("pages.about.breadcrumb")}](${url(pathFor("about", "en"))}): ${en("pages.about.summary")}`,
    "",
  ].join("\n");
}
