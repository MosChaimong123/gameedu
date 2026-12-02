import { z } from "zod";
import { CLASSROOM_GRADE_OPTIONS } from "@/lib/classroom-grade-options";
import { CLASSROOM_THEME_PRESETS } from "@/lib/classroom-theme-presets";

const cleanOptionalText = (max: number) => z.string().trim().max(max).nullable().optional();

export const classroomSettingsSchema = z.object({
  name: z.string().trim().min(1).max(120),
  grade: cleanOptionalText(40),
  customGradeName: cleanOptionalText(40),
  roomNumber: cleanOptionalText(16).refine((value) => !value || !/[\u0000-\u001F\u007F]/.test(value), "Invalid room number"),
  subjectId: cleanOptionalText(80),
  customSubjectName: cleanOptionalText(120),
  theme: z.string().trim().min(1).max(160),
}).superRefine((data, ctx) => {
  if (data.subjectId && data.customSubjectName) ctx.addIssue({ code: "custom", path: ["customSubjectName"], message: "Choose a catalog subject or a custom subject, not both" });
  if (data.customGradeName && data.grade && CLASSROOM_GRADE_OPTIONS.includes(data.grade as never)) ctx.addIssue({ code: "custom", path: ["customGradeName"], message: "Choose a standard grade or a custom grade, not both" });
  const knownTheme = CLASSROOM_THEME_PRESETS.some((preset) => preset.value === data.theme);
  if (!knownTheme && !data.theme.startsWith("custom:")) ctx.addIssue({ code: "custom", path: ["theme"], message: "Invalid theme" });
});

export type ClassroomSettingsValues = z.infer<typeof classroomSettingsSchema>;

export function normalizeOptionalText(value: string | null | undefined) {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}
