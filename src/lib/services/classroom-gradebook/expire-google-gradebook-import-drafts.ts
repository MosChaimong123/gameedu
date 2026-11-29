import { db } from "@/lib/db";

export async function expireGoogleGradebookImportDrafts(input: {
  now?: Date;
  batchSize?: number;
} = {}) {
  const now = input.now ?? new Date();
  const batchSize = Math.min(Math.max(input.batchSize ?? 200, 1), 500);
  const expired = await db.gradebookSheetImportDraft.findMany({
    where: { status: "DRAFT", expiresAt: { lte: now } },
    orderBy: { expiresAt: "asc" },
    take: batchSize,
    select: { id: true },
  });
  if (expired.length === 0) return { scanned: 0, updated: 0, hasMore: false, asOf: now };
  const updated = await db.gradebookSheetImportDraft.updateMany({
    where: { id: { in: expired.map((draft) => draft.id) }, status: "DRAFT", expiresAt: { lte: now } },
    data: { status: "STALE" },
  });
  return {
    scanned: expired.length,
    updated: updated.count,
    hasMore: expired.length === batchSize,
    asOf: now,
  };
}
