/**
 * /data/<name>.json: the sourced data behind the calculators, published as
 * is so assistants and other tools can read it. See src/lib/llms.ts.
 */

import type { APIRoute, GetStaticPaths } from "astro";
import { OPEN_DATA } from "../../lib/llms.ts";

export const getStaticPaths: GetStaticPaths = () =>
  OPEN_DATA.map((file) => ({ params: { name: file.name }, props: { data: file.data } }));

export const GET: APIRoute = ({ props }) =>
  new Response(JSON.stringify(props.data), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
