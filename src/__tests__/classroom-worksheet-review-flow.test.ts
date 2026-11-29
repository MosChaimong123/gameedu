import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const tableSource = readFileSync(
  resolve(process.cwd(), "src/components/classroom/classroom-table.tsx"),
  "utf8"
);
const dialogSource = readFileSync(
  resolve(process.cwd(), "src/components/classroom/worksheet-submission-review-dialog.tsx"),
  "utf8"
);

describe("classroom worksheet review flow contract", () => {
  it("builds the manual review queue only from worksheet items that need review", () => {
    expect(tableSource).toContain('dbAssignmentTypeToFormType(assignment.type) !== "worksheet"');
    expect(tableSource).toContain("itemResults.filter((item) => item.needsReview)");
    expect(tableSource).toContain("itemResults.some((item) => item.needsReview)");
  });

  it("pushes a saved result back into the live gradebook state", () => {
    expect(tableSource).toContain("applyWorksheetReviewResult");
    expect(tableSource).toContain("score: result.score");
    expect(tableSource).toContain("content: result.content");
    expect(tableSource).toContain("onSaved={(result)");
  });

  it("supports saving and moving through the current filtered queue", () => {
    expect(dialogSource).toContain("worksheetReviewSaveAndNextAction");
    expect(dialogSource).toContain("onSaveAndNext?.()");
    expect(tableSource).toContain("activeWorksheetReviewKey");
    expect(tableSource).toContain("pendingWorksheetReviews[(index + 1) % pendingWorksheetReviews.length]");
  });
});
