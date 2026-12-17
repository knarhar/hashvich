/**
 * Banks' own buy/sell rates for USD, EUR and RUB, from two places:
 *
 *   - live: src/data/bank-rates-latest.json, fetched by
 *     scripts/fetch-bank-rates.mjs before every deploy (twice a day), with
 *     margins against that day's CBA rate;
 *   - snapshot: `conversion.rates_observed` in src/data/fx-and-fees.json,
 *     captured once on 2026-10-26. Used for a bank the fetch could not read
 *     (ACBA and Converse Bank are never read automatically; see the script).
 *
 * Every bank's rates carry the date they were captured, so the page can say
 * which banks are current and which are the older snapshot.
 */

import fxData from "../data/fx-and-fees.json" with { type: "json" };
import liveData from "../data/bank-rates-latest.json" with { type: "json" };
import { CBA_SNAPSHOT } from "./cba-rates.ts";

export type RateCurrency = "USD" | "EUR" | "RUB";
export type RateType = "cash" | "cashless";

export interface Margin {
  /** What you lose selling the currency to the bank, % of the CBA rate. */
  buy: number;
  /** What you lose buying it from the bank, % of the CBA rate. */
  sell: number;
}

export interface BankRates {
  id: string;
  /** ISO date the rates were captured. */
  date: string;
  live: boolean;
  sourceUrl: string;
  margin: Record<RateType, Partial<Record<RateCurrency, Margin>>>;
}

const CURRENCIES: RateCurrency[] = ["USD", "EUR", "RUB"];
const TYPES: RateType[] = ["cash", "cashless"];

interface Row {
  currency: string;
  rate_type: string;
  margin_buy_pct: number | null;
  margin_sell_pct: number | null;
}

function margins(rows: Row[]): BankRates["margin"] {
  const out: BankRates["margin"] = { cash: {}, cashless: {} };
  for (const type of TYPES) {
    for (const cur of CURRENCIES) {
      const r = rows.find((x) => x.currency === cur && x.rate_type === type);
      if (r && r.margin_buy_pct !== null && r.margin_sell_pct !== null) {
        out[type][cur] = { buy: r.margin_buy_pct, sell: r.margin_sell_pct };
      }
    }
  }
  return out;
}

const live = new Map(liveData.banks.map((b) => [b.id, b]));

/**
 * Live rates when the last fetch read the bank, else its snapshot.
 * `snapshot: true` always gives the snapshot (fixed figures for tests).
 */
export function bankRates(bank: (typeof fxData.banks)[number], { snapshot = false } = {}): BankRates {
  const fresh = snapshot ? undefined : live.get(bank.id);
  if (fresh) {
    return { id: bank.id, date: liveData.date, live: true, sourceUrl: fresh.source_url, margin: margins(fresh.rates) };
  }
  return {
    id: bank.id,
    date: CBA_SNAPSHOT.date,
    live: false,
    sourceUrl: bank.conversion.source_url,
    margin: margins(bank.conversion.rates_observed as Row[]),
  };
}

/** The day the live rates were fetched (Yerevan time). */
export const LIVE_RATES_DATE: string = liveData.date;
