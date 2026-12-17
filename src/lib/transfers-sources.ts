/**
 * The source list shown at the foot of the transfers page: each compared
 * bank's tariff document (src/data/fx-and-fees.json) and the latest CBA rate
 * the amounts are converted at.
 */

import data from "../data/fx-and-fees.json" with { type: "json" };
import { CBA_LATEST, CBA_LATEST_SOURCE } from "./cba-rates.ts";
import { FEE_ROWS, COMPARED_BANKS } from "./transfers.ts";
import type { SourceEntry } from "./sources.ts";

/** One entry per bank: the tariff row for sending dollars abroad. */
export const TRANSFER_SOURCES: SourceEntry[] = [
  ...COMPARED_BANKS.map((bank) => {
    const row = bank.fees[FEE_ROWS[bank.id]!.USD]!;
    return {
      labelKey: bank.id,
      sourceName: row.source_name ?? "",
      sourceUrl: row.source_url,
      effectiveFrom: row.effective_from ?? null,
      evidence: row.evidence ?? "",
      unsure: row.unsure === true,
    };
  }),
  {
    labelKey: "rate",
    sourceName: CBA_LATEST_SOURCE.name,
    sourceUrl: CBA_LATEST_SOURCE.url,
    effectiveFrom: CBA_LATEST.date,
    evidence: CBA_LATEST_SOURCE.evidence,
    unsure: false,
  },
];

export const LAST_VERIFIED: string = data._readme.last_verified;
