/**
 * The bank comparison bound to src/data/fx-and-fees.json.
 *
 * Each bank publishes several fee rows for the same transfer (branch or
 * online, who pays the correspondent bank). The calculator compares one row
 * per bank: the online rate for a transfer from an account, the same rows
 * as the comparison table in docs/fx-and-fees-notes.md. They are picked by
 * position below, and tests/transfers.test.ts checks each pick against the
 * row's own description, so a reordered data file fails loudly.
 *
 * ADVISORY ONLY. Bank buy/sell margins come from src/lib/bank-rates.ts:
 * refreshed twice a day where the bank's site can be read, else the
 * 2026-10-26 snapshot. The page shows which is which.
 */

import data from "../data/fx-and-fees.json" with { type: "json" };
import {
  compareBanks as coreCompare,
  transfersBreakdown as coreBreakdown,
  type BankParams,
  type Currency,
  type Fee,
  type TransferInput,
  type TransfersParams,
} from "./transfers-core.ts";
import { CBA_RATES, CBA_SNAPSHOT } from "./cba-rates.ts";
import { LIVE_RATES_DATE, bankRates, type Margin } from "./bank-rates.ts";

export type { BankCost, Currency, Direction, TransferInput, TransfersParams } from "./transfers-core.ts";

/** Which fee row of each bank the comparison reads, by index in `fees`. */
export const FEE_ROWS: Record<string, { USD: number; EUR: number; RUB: number; receive: number }> = {
  ardshinbank: { USD: 2, EUR: 6, RUB: 11, receive: 12 },
  ameriabank: { USD: 1, EUR: 7, RUB: 11, receive: 16 },
  acba: { USD: 2, EUR: 4, RUB: 5, receive: 7 },
  amiobank: { USD: 1, EUR: 3, RUB: 5, receive: 6 },
  evocabank: { USD: 0, EUR: 3, RUB: 7, receive: 14 },
  armeconombank: { USD: 0, EUR: 3, RUB: 7, receive: 9 },
  conversebank: { USD: 1, EUR: 3, RUB: 7, receive: 8 },
  idbank: { USD: 2, EUR: 3, RUB: 8, receive: 16 },
};

type FeeRow = (typeof data.banks)[number]["fees"][number];

/** A fee row as a Fee, or null when the row publishes no amount at all. */
function toFee(row: FeeRow): Fee | null {
  const tiers = "tiers" in row && Array.isArray(row.tiers) ? (row.tiers as Fee["tiers"]) : null;
  if (row.percent === null && row.fixed === null && !tiers) return null;
  return { percent: row.percent, min: row.min, max: row.max, fixed: row.fixed, tiers };
}

const CURRENCIES: Currency[] = ["USD", "EUR", "RUB"];

/** Banks with published fees and rates. Inecobank's site could not be read. */
export const COMPARED_BANKS = data.banks.filter((b) => b.id in FEE_ROWS);
export const MISSING_BANKS = data.banks.filter((b) => !(b.id in FEE_ROWS)).map((b) => b.id);

type Bank = (typeof COMPARED_BANKS)[number];

function bankParams(bank: Bank, margin: (cur: Currency) => Margin): BankParams {
  const rows = FEE_ROWS[bank.id]!;
  return {
    id: bank.id,
    send: Object.fromEntries(CURRENCIES.map((c) => [c, toFee(bank.fees[rows[c]]!)])) as Record<Currency, Fee | null>,
    receive: toFee(bank.fees[rows.receive]!),
    margin: Object.fromEntries(CURRENCIES.map((c) => [c, margin(c)])) as BankParams["margin"],
  };
}

function cashless(bank: Bank, rates: ReturnType<typeof bankRates>, cur: Currency): Margin {
  const m = rates.margin.cashless[cur];
  if (!m) throw new Error(`${bank.id}: no cashless ${cur} rate`);
  return m;
}

/** Each compared bank's rates: live where the last fetch read them, else the snapshot. */
export const BANK_RATES = Object.fromEntries(COMPARED_BANKS.map((b) => [b.id, bankRates(b)]));

/** Banks whose rates are the 2026-10-26 snapshot, in data-file order. */
export const SNAPSHOT_BANKS: string[] = COMPARED_BANKS.filter((b) => !BANK_RATES[b.id]!.live).map((b) => b.id);
export const LIVE_BANKS: string[] = COMPARED_BANKS.filter((b) => BANK_RATES[b.id]!.live).map((b) => b.id);

/**
 * What the page and the calculator use. The amount is converted at the
 * latest CBA rate; each margin is a percentage of the CBA rate of the day
 * its bank's rates were captured.
 */
export const TRANSFERS_PARAMS: TransfersParams = {
  cba: CBA_RATES.amdPer,
  banks: COMPARED_BANKS.map((b) => bankParams(b, (c) => cashless(b, BANK_RATES[b.id]!, c))),
};

/**
 * Every bank at its 2026-10-26 snapshot and that day's CBA rate. Fixed, so
 * tests can check figures worked by hand.
 */
export const SNAPSHOT_TRANSFERS_PARAMS: TransfersParams = {
  cba: CBA_SNAPSHOT.amdPer,
  banks: COMPARED_BANKS.map((b) => bankParams(b, (c) => cashless(b, bankRates(b, { snapshot: true }), c))),
};

/** When the current bank rates were fetched; the snapshot date if none were. */
export const RATES_DATE = LIVE_BANKS.length > 0 ? LIVE_RATES_DATE : CBA_SNAPSHOT.date;

/** The CBA rate the amount is converted at. */
export const CBA_DATE = CBA_RATES.date;

export function compareBanks(input: TransferInput) {
  return coreCompare(TRANSFERS_PARAMS, input);
}

export function transfersBreakdown(input: TransferInput) {
  return coreBreakdown(TRANSFERS_PARAMS, input);
}
