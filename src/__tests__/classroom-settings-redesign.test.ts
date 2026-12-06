import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CLASSROOM_THEME_PRESETS } from "@/lib/classroom-theme-presets";

describe("classroom settings redesign contracts", () => {
  it("uses exactly sixteen shared theme presets", () => {
    expect(CLASSROOM_THEME_PRESETS).toHaveLength(16);
    expect(new Set(CLASSROOM_THEME_PRESETS.map((theme) => theme.value)).size).toBe(16);
  });

  it("keeps list-card management in the three-dot menu and removes LINE readiness", () => {
    const source = readFileSync(resolve(process.cwd(), "src/components/classroom/classroom-card.tsx"), "utf8");
    expect(source).toContain("ClassroomManagementButton");
    expect(source).not.toContain("lineReadiness");
    expect(source).not.toContain("ClassroomDuplicateButton");
  });

  it("edits basics in the room menu and redirects old settings links", () => {
    const dialog = readFileSync(resolve(process.cwd(), "src/components/classroom/classroom-basics-dialog.tsx"), "utf8");
    const toolbar = readFileSync(resolve(process.cwd(), "src/components/classroom/classroom-dashboard-toolbar.tsx"), "utf8");
    const legacyRoute = readFileSync(resolve(process.cwd(), "src/app/dashboard/classrooms/[id]/settings/page.tsx"), "utf8");
    expect(dialog).toContain("classroomSettingsSchema.safeParse");
    expect(toolbar).toContain("<ClassroomBasicsDialog");
    expect(legacyRoute).toContain("redirect(");
  });
});
