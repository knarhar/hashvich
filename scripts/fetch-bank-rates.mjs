/**
 * Fetch banks' own buy/sell rates for USD, EUR and RUB into
 * src/data/bank-rates-latest.json, before the site is built.
 *
 * Runs after scripts/fetch-cba-rates.mjs (it measures each bank's margin
 * against the CBA rate that script just saved), in the deploy workflow,
 * twice a day. See .github/workflows/deploy.yml.
 *
 * Only public pages and endpoints that each bank's robots.txt leaves open
 * (checked 2026-12-17). Two banks are left out on purpose, per
 * docs/fx-and-fees-notes.md: ACBA (its rates load from /api/, which its
 * robots.txt disallows) and Inecobank (Cloudflare bot check). Converse Bank
 * is left out too: its site is a script-rendered app behind a Cloudflare
 * check. The calculator keeps their 2026-10-26 snapshot and says so.
 *
 * One bank that cannot be read, or whose numbers look wrong, does not stop
 * the deploy: it is listed under `failed` and the site falls back to that
 * bank's snapshot. If no bank at all can be read (or the CBA file is
 * broken), the script fails, the deploy stops and the site keeps the rates
 * of its last good build.
 *
 * No dependencies: Node's own fetch and regular expressions over the pages.
 */

import { readFile, writeFile } from "node:fs/promises";
import { X509Certificate } from "node:crypto";
import https from "node:https";
import tls from "node:tls";

const OUT = new URL("../src/data/bank-rates-latest.json", import.meta.url);
const CBA = JSON.parse(await readFile(new URL("../src/data/cba-latest.json", import.meta.url), "utf8"));
const FX = JSON.parse(await readFile(new URL("../src/data/fx-and-fees.json", import.meta.url), "utf8"));
const bankName = (id) => FX.banks.find((b) => b.id === id)?.name ?? id;

const UA = "Mozilla/5.0 (compatible; HashvichRates/1.0; +https://github.com/knarhar/hashvich)";
const CURRENCIES = ["USD", "EUR", "RUB"];

const cbaRate = Object.fromEntries(
  CURRENCIES.map((iso) => {
    const r = CBA.rates.find((x) => x.iso === iso);
    if (!r || !(r.rate > 0)) throw new Error(`cba-latest.json has no ${iso} rate`);
    return [iso, r.rate / r.amount];
  }),
);

/**
 * GET with cookies kept across redirects: Ameriabank sets a cookie on a 302
 * to its own address and loops forever without it.
 */
async function get(url, { json = false } = {}) {
  const cookies = new Map();
  let current = url;
  for (let hop = 0; hop < 6; hop++) {
    const response = await fetch(current, {
      redirect: "manual",
      headers: {
        "User-Agent": UA,
        Accept: json ? "application/json" : "text/html,*/*",
        "Accept-Language": "hy,en;q=0.8",
        ...(cookies.size ? { Cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join("; ") } : {}),
      },
      signal: AbortSignal.timeout(30_000),
    });
    for (const line of response.headers.getSetCookie()) {
      const [pair] = line.split(";");
      const at = pair.indexOf("=");
      if (at > 0) cookies.set(pair.slice(0, at).trim(), pair.slice(at + 1).trim());
    }
    if (response.status >= 300 && response.status < 400 && response.headers.get("location")) {
      current = new URL(response.headers.get("location"), current).href;
      continue;
    }
    if (!response.ok) throw new Error(`${current} answered ${response.status}`);
    return json ? response.json() : response.text();
  }
  throw new Error(`${url}: too many redirects`);
}

/**
 * For a server that sends its certificate without the intermediate one
 * (idbank.am): download the intermediate from the "CA Issuers" address the
 * certificate itself names, then verify the full chain against the usual
 * root certificates. Verification stays on; nothing is trusted blindly.
 */
async function getMissingIntermediate(url) {
  const { hostname } = new URL(url);
  const issuerUrl = await new Promise((resolve, reject) => {
    const socket = tls.connect(
      { host: hostname, port: 443, servername: hostname, rejectUnauthorized: false },
      () => {
        const info = socket.getPeerCertificate().infoAccess?.["CA Issuers - URI"]?.[0];
        socket.end();
        info ? resolve(info) : reject(new Error(`${hostname}: certificate names no issuer URL`));
      },
    );
    socket.on("error", reject);
  });
  const response = await fetch(issuerUrl, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${issuerUrl} answered ${response.status}`);
  const intermediate = new X509Certificate(Buffer.from(await response.arrayBuffer()));
  const ca = [...tls.rootCertificates, intermediate.toString()];
  return new Promise((resolve, reject) => {
    const request = https.get(url, { ca, headers: { "User-Agent": UA, Accept: "text/html,*/*" }, timeout: 30_000 }, (res) => {
      if (res.statusCode !== 200) return reject(new Error(`${url} answered ${res.statusCode}`));
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => (body += chunk));
      res.on("end", () => resolve(body));
    });
    request.on("timeout", () => request.destroy(new Error(`${url} timed out`)));
    request.on("error", reject);
  });
}

const num = (s) => Number(String(s).trim().replace(",", "."));
const decodeHtml = (s) =>
  s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** One parser per bank: returns [{ currency, rate_type, buy, sell }]. */
const BANKS = [
  {
    id: "ardshinbank",
    source_url: "https://ardshinbank.am/api/currency",
    async read() {
      const body = await get(this.source_url, { json: true });
      const out = [];
      for (const [key, rate_type] of [["cash", "cash"], ["no_cash", "cashless"]]) {
        for (const r of body.data.currencies[key] ?? []) {
          if (!r) continue;
          const currency = r.type === "RUR" ? "RUB" : r.type;
          out.push({ currency, rate_type, buy: num(r.buy), sell: num(r.sell) });
        }
      }
      return out;
    },
  },
  {
    id: "ameriabank",
    source_url: "https://ameriabank.am/",
    async read() {
      const html = await get(this.source_url);
      // Rates table: currency, cash buy, cash sell, non-cash buy, non-cash sell
      // (header row "կանխիկ" then "անկանխիկ").
      const out = [];
      const row =
        /<tr class="Item">\s*<td align="center">([A-Z]{3})<\/td>\s*<td align="right">([\d.]+)<\/td>\s*<td align="right">([\d.]+)<\/td>\s*<td align="right">([\d.]+)<\/td>\s*<td align="right">([\d.]+)<\/td>/g;
      const seen = new Set();
      for (const [, currency, cb, cs, nb, ns] of html.matchAll(row)) {
        if (seen.has(currency)) continue; // the first table is the rates table
        seen.add(currency);
        out.push({ currency, rate_type: "cash", buy: num(cb), sell: num(cs) });
        out.push({ currency, rate_type: "cashless", buy: num(nb), sell: num(ns) });
      }
      return out;
    },
  },
  {
    id: "amiobank",
    source_url: "https://amiobank.am/",
    async read() {
      const html = (await get(this.source_url)).replace(/\\"/g, '"');
      const out = [];
      const seen = new Set();
      const row =
        /"currency":"([A-Z]{3})","buyValue":"([\d.]+)","sellValue":"([\d.]+)","actualityDateTime":"[^"]*","isCash":(true|false)/g;
      for (const [, currency, buy, sell, isCash] of html.matchAll(row)) {
        const rate_type = isCash === "true" ? "cash" : "cashless";
        if (seen.has(currency + rate_type)) continue;
        seen.add(currency + rate_type);
        out.push({ currency, rate_type, buy: num(buy), sell: num(sell) });
      }
      return out;
    },
  },
  {
    id: "evocabank",
    source_url: "https://www.evoca.am/hy",
    async read() {
      const html = await get(this.source_url);
      // Tabs: #tab-1 "Կանխիկ" (cash), #tab-2 "Անկանխիկ" (non-cash).
      const tab = (n) => {
        const start = html.indexOf(`id="tab-${n}"`);
        const end = html.indexOf(`id="tab-${n + 1}"`);
        if (start < 0 || end < 0) throw new Error(`evoca: tab ${n} not found`);
        return html.slice(start, end);
      };
      const out = [];
      for (const [n, rate_type] of [[1, "cash"], [2, "cashless"]]) {
        const row = /exchange__icon--[a-z]+[^>]*>([A-Z]{3})<\/span>\s*<\/td>\s*<td[^>]*>\s*([\d.]+)\s*<\/td>\s*<td[^>]*>\s*([\d.]+)\s*<\/td>/g;
        for (const [, currency, buy, sell] of tab(n).matchAll(row)) {
          out.push({ currency, rate_type, buy: num(buy), sell: num(sell) });
        }
      }
      return out;
    },
  },
  {
    id: "armeconombank",
    source_url: "https://aeb.am/hy",
    async read() {
      const html = await get(this.source_url);
      const raw = /<input[^>]*id="rates"[^>]*value="([^"]*)"/.exec(html)?.[1];
      if (!raw) throw new Error("aeb: no rates input");
      const out = [];
      for (const r of JSON.parse(decodeHtml(raw))) {
        const currency = r.currency === "RUR" ? "RUB" : r.currency;
        out.push({ currency, rate_type: "cash", buy: num(r.buy), sell: num(r.sell) });
        out.push({ currency, rate_type: "cashless", buy: num(r.buyNC), sell: num(r.sellNC) });
      }
      return out;
    },
  },
  {
    id: "idbank",
    source_url: "https://idbank.am/rates/",
    async read() {
      const out = [];
      for (const [param, rate_type] of [["CASH", "cash"], ["NO_CASH", "cashless"]]) {
        // Icons (flags, up/down arrows) sit inside the cells: drop them first.
        const html = (await getMissingIntermediate(`${this.source_url}?RATE_TYPE=${param}`)).replace(/<svg[\s\S]*?<\/svg>/g, "");
        const cell = String.raw`<div class="m-exchange__table-cell">\s*`;
        const row = new RegExp(
          String.raw`${cell}1 ([A-Z]{3})\s*</div>\s*${cell}([\d.]+)\s*</div>\s*${cell}([\d.]+)\s*</div>`,
          "g",
        );
        for (const [, currency, buy, sell] of html.matchAll(row)) {
          out.push({ currency, rate_type, buy: num(buy), sell: num(sell) });
        }
      }
      return out;
    },
  },
];

const round2 = (v) => Math.round(v * 100) / 100;

/** Keep USD/EUR/RUB, check them against the CBA rate, add margins. */
function check(rows) {
  const kept = [];
  for (const currency of CURRENCIES) {
    for (const rate_type of ["cash", "cashless"]) {
      const r = rows.find((x) => x.currency === currency && x.rate_type === rate_type);
      if (!r) continue;
      const cba = cbaRate[currency];
      const sane =
        r.buy > 0 && r.sell > 0 && r.buy <= r.sell && Math.abs(r.buy / cba - 1) < 0.2 && Math.abs(r.sell / cba - 1) < 0.2;
      if (!sane) throw new Error(`${currency} ${rate_type} looks wrong: buy ${r.buy}, sell ${r.sell}, CBA ${cba}`);
      kept.push({
        ...r,
        margin_buy_pct: round2(((cba - r.buy) / cba) * 100),
        margin_sell_pct: round2(((r.sell - cba) / cba) * 100),
      });
    }
    if (!kept.some((r) => r.currency === currency && r.rate_type === "cashless")) {
      throw new Error(`no cashless ${currency} rate`);
    }
  }
  return kept;
}

const banks = [];
const failed = [];
for (const bank of BANKS) {
  try {
    const rates = check(await bank.read());
    const capturedAt = new Date();
    banks.push({
      id: bank.id,
      source_name: `${bankName(bank.id)}, public rates page`,
      source_url: bank.source_url,
      captured_at: capturedAt.toISOString(),
      last_verified: new Date(capturedAt.getTime() + 4 * 3600_000).toISOString().slice(0, 10),
      rates,
    });
  } catch (error) {
    failed.push({ id: bank.id, reason: String(error.message ?? error) });
  }
}

const now = new Date();
const data = {
  _readme:
    "Generated by scripts/fetch-bank-rates.mjs from each bank's public rates page. " +
    "Overwritten before every deploy; do not edit by hand. Margins are against the CBA rate in `cba`. " +
    "Banks missing here (failed, or not read on purpose) fall back to their snapshot in fx-and-fees.json.",
  fetched_at: now.toISOString(),
  // The day in Yerevan (UTC+4, no daylight saving).
  date: new Date(now.getTime() + 4 * 3600_000).toISOString().slice(0, 10),
  cba: { date: CBA.date, source_url: CBA.source_url, amd_per_unit: cbaRate },
  banks,
  failed,
};

if (banks.length === 0) {
  throw new Error(`No bank's rates could be read: ${failed.map((f) => `${f.id}: ${f.reason}`).join("; ")}`);
}

await writeFile(OUT, JSON.stringify(data, null, 2) + "\n");
console.log(`Bank rates of ${data.date}: ${banks.map((b) => b.id).join(", ") || "none"}`);
for (const f of failed) console.warn(`  skipped ${f.id}: ${f.reason}`);
