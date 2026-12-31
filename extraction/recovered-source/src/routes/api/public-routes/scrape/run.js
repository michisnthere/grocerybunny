import { createFileRoute } from "@tanstack/react-router";
import { secrets } from "base44:runtime";
import { verifyCaller } from "@/lib/auth-middleware";
import { runAllScrapes } from "@/lib/scraping/runner.server";

// Constant-time comparison so a wrong token cannot be narrowed down by timing.
const sameToken = (provided, expected) => {
  if (!provided || provided.length !== expected.length) return false;
  let diff = 0;
  for (let index = 0; index < expected.length; index += 1) {
    diff |= provided.charCodeAt(index) ^ expected.charCodeAt(index);
  }
  return diff === 0;
};

const verifyRunToken = ({ request }) => {
  const expected = secrets.get("SCRAPE_RUN_TOKEN");
  if (!expected) return null;
  return sameToken(request.headers.get("x-scrape-token"), expected) ? { kind: "scheduler" } : null;
};

export const Route = createFileRoute("/api/public-routes/scrape/run")({
  server: {
    middleware: [verifyCaller(verifyRunToken)],
    handlers: {
      POST: async ({ context }) => {
        const runs = await runAllScrapes(context.getBase44().asServiceRole);
        return Response.json({
          runs: runs.map((run) => ({
            store_id: run.store_id,
            status: run.status,
            retrieved: run.retrieved,
            valid: run.valid,
            rejected: run.rejected,
            created: run.created,
            updated: run.updated,
            expired: run.expired,
          })),
        });
      },
    },
  },
});