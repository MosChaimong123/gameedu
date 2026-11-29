import { afterEach, describe, expect, it } from "vitest";
import {
  getGoogleSheetsPilotClassroomIds,
  isGoogleSheetsGradebookEnabled,
  isGoogleSheetsGradebookEnabledForClass,
  requireGoogleSheetsGradebookRollout,
} from "@/lib/google-workspace/google-sheets-rollout";

afterEach(() => {
  delete process.env.GOOGLE_SHEETS_GRADEBOOK_ENABLED;
  delete process.env.GOOGLE_SHEETS_PILOT_CLASSROOM_IDS;
});

describe("Google Sheets gradebook rollout", () => {
  it("fails closed unless the feature and classroom are explicitly enabled", () => {
    expect(isGoogleSheetsGradebookEnabled()).toBe(false);
    expect(isGoogleSheetsGradebookEnabledForClass("class-1")).toBe(false);
    expect(requireGoogleSheetsGradebookRollout("class-1")?.status).toBe(404);
  });

  it("stays closed when enabled without an allowlist", () => {
    process.env.GOOGLE_SHEETS_GRADEBOOK_ENABLED = "true";
    expect(isGoogleSheetsGradebookEnabledForClass("class-1")).toBe(false);
  });

  it("normalizes the allowlist and uses exact classroom ids", () => {
    process.env.GOOGLE_SHEETS_GRADEBOOK_ENABLED = "true";
    process.env.GOOGLE_SHEETS_PILOT_CLASSROOM_IDS = " class-1, class-2 ,,class-1 ";
    expect(getGoogleSheetsPilotClassroomIds()).toEqual(["class-1", "class-2"]);
    expect(isGoogleSheetsGradebookEnabledForClass("class-1")).toBe(true);
    expect(isGoogleSheetsGradebookEnabledForClass("class-10")).toBe(false);
  });

  it("requires an explicit wildcard for global rollout", () => {
    process.env.GOOGLE_SHEETS_GRADEBOOK_ENABLED = "true";
    process.env.GOOGLE_SHEETS_PILOT_CLASSROOM_IDS = "*";
    expect(isGoogleSheetsGradebookEnabledForClass("class-1")).toBe(true);
    expect(requireGoogleSheetsGradebookRollout("class-1")).toBeNull();
  });
});
