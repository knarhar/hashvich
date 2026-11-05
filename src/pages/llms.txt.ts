/**
 * /llms.txt: an index of the site for AI assistants. See src/lib/llms.ts.
 */

import type { APIRoute } from "astro";
import { buildLlmsTxt } from "../lib/llms.ts";

export const GET: APIRoute = ({ site }) =>
  new Response(buildLlmsTxt(site ?? new URL("http://localhost:4321")), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
