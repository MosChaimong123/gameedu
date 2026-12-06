import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CLASSROOM_THEME_PRESETS } from "@/lib/classroom-theme-presets";

describe("classroom settings redesign contracts", () => {
  it("uses exactly sixteen shared theme presets", () => {
    expect(CLASSROOM_THEME_PRESETS).toHaveLength(16);
    expect(new Set(CLASSROOM_THEME_PRESETS.map((theme) => theme.value)).size).toBe(16);
  });

  it("keeps duplicate/delete actions in the three-dot menu and removes LINE readiness", () => {
    const source = readFileSync(resolve(process.cwd(), "src/components/classroom/classroom-card.tsx"), "utf8");
    expect(source).toContain("ClassroomManagementButton");
    expect(source).not.toContain("lineReadiness");
    expect(source).not.toContain("ClassroomDuplicateButton");
  });

  it("keeps room basics settings on the classroom card and removes it from the room toolbar", () => {
    const dialog = readFileSync(resolve(process.cwd(), "src/components/classroom/classroom-basics-dialog.tsx"), "utf8");
    const management = readFileSync(resolve(process.cwd(), "src/components/classroom/classroom-management-button.tsx"), "utf8");
    const card = readFileSync(resolve(process.cwd(), "src/components/classroom/classroom-card.tsx"), "utf8");
    const toolbar = readFileSync(resolve(process.cwd(), "src/components/classroom/classroom-dashboard-toolbar.tsx"), "utf8");
    const legacyRoute = readFileSync(resolve(process.cwd(), "src/app/dashboard/classrooms/[id]/settings/page.tsx"), "utf8");
    expect(dialog).toContain("classroomSettingsSchema.safeParse");
    expect(dialog).toContain("max-w-[1120px]");
    expect(dialog).toContain("getThemeBgClass(preset.value)");
    expect(dialog).toContain("aria-pressed={selected}");
    expect(management).toContain("ClassroomBasicsDialog");
    expect(management).toContain("ตั้งค่าห้อง");
    expect(card).toContain("<ClassroomManagementButton classroom={classroom}");
    expect(toolbar).not.toContain("ClassroomBasicsDialog");
    expect(toolbar).not.toContain("t(\"openSettings\")");
    expect(legacyRoute).toContain("redirect(");
  });
});
