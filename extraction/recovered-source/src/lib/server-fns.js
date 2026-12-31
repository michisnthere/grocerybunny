import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { STORE_IDS } from "@/lib/scraping/normalize";
import { isPublicFeedUrl } from "@/lib/scraping/rules";
import { pipelineSnapshot, runAllScrapes, runStoreScrape, saveSource } from "@/lib/scraping/runner.server";

const StoreId = z.enum(STORE_IDS);

const SourceInput = z
  .object({
    storeId: StoreId,
    kind: z.enum(["none", "sample", "url"]),
    feedUrl: z.string().trim().max(500).optional(),
  })
  .refine((data) => data.kind !== "url" || isPublicFeedUrl(data.feedUrl ?? ""), {
    message: "A feed URL must be a public https address.",
    path: ["feedUrl"],
  });

export const getPipelineStatus = createServerFn({ method: "GET" }).handler(({ context }) =>
  pipelineSnapshot(context.getBase44().asServiceRole),
);

export const runScrapes = createServerFn({ method: "POST" })
  .validator(z.object({ storeId: StoreId.optional() }))
  .handler(async ({ data, context }) => {
    const db = context.getBase44().asServiceRole;
    const runs = data.storeId ? [await runStoreScrape(db, data.storeId)] : await runAllScrapes(db);
    return { runs };
  });

export const setStoreSource = createServerFn({ method: "POST" })
  .validator(SourceInput)
  .handler(({ data, context }) =>
    saveSource(context.getBase44().asServiceRole, {
      storeId: data.storeId,
      kind: data.kind,
      feedUrl: data.feedUrl ?? "",
    }),
  );