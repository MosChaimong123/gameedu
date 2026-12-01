import { z } from "zod";

const termSchema = z.object({
  id: z.string().trim().min(1).max(60),
  name: z.string().trim().min(1).max(80),
});

const categorySchema = z.object({
  id: z.string().trim().min(1).max(60),
  name: z.string().trim().min(1).max(80),
  weight: z.number().int().min(0).max(100),
});

const gradeBandSchema = z.object({
  label: z.string().trim().min(1).max(20),
  minPercent: z.number().min(0).max(100),
});

const assignmentMappingSchema = z.object({
  termId: z.string().trim().min(1).max(60),
  categoryId: z.string().trim().min(1).max(60),
});

export const FIXED_CLASSROOM_TERMS = [
  { id: "term-1", name: "ภาคเรียนที่ 1" },
  { id: "term-2", name: "ภาคเรียนที่ 2" },
] as const;

export const classroomAcademicConfigSchema = z.object({
  version: z.literal(1),
  academicYear: z.string().trim().max(40),
  activeTermId: z.string().trim().min(1).max(60),
  terms: z.array(termSchema).length(2),
  categories: z.array(categorySchema).min(1).max(12),
  gradeBands: z.array(gradeBandSchema).min(1).max(16),
  assignmentMappings: z.record(z.string().min(1), assignmentMappingSchema),
  missingScorePolicy: z.enum(["exclude", "zero"]),
  calculationStatus: z.enum(["draft", "active"]),
}).superRefine((config, ctx) => {
  const termIds = new Set(config.terms.map((term) => term.id));
  const hasFixedTerms = FIXED_CLASSROOM_TERMS.every(
    (fixedTerm, index) =>
      config.terms[index]?.id === fixedTerm.id && config.terms[index]?.name === fixedTerm.name
  );
  if (!hasFixedTerms || termIds.size !== config.terms.length || !termIds.has(config.activeTermId)) {
    ctx.addIssue({ code: "custom", path: ["activeTermId"], message: "INVALID_TERMS" });
  }

  if (new Set(config.categories.map((category) => category.id)).size !== config.categories.length) {
    ctx.addIssue({ code: "custom", path: ["categories"], message: "DUPLICATE_CATEGORY_IDS" });
  }
  const categoryIds = new Set(config.categories.map((category) => category.id));
  for (const [assignmentId, mapping] of Object.entries(config.assignmentMappings)) {
    if (!termIds.has(mapping.termId) || !categoryIds.has(mapping.categoryId)) {
      ctx.addIssue({
        code: "custom",
        path: ["assignmentMappings", assignmentId],
        message: "INVALID_ASSIGNMENT_MAPPING",
      });
    }
  }
  if (config.calculationStatus === "active") {
    if (!config.academicYear) {
      ctx.addIssue({ code: "custom", path: ["academicYear"], message: "ACADEMIC_YEAR_REQUIRED" });
    }
    if (!Object.values(config.assignmentMappings).some((mapping) => mapping.termId === config.activeTermId)) {
      ctx.addIssue({
        code: "custom",
        path: ["assignmentMappings"],
        message: "ACTIVE_TERM_MAPPING_REQUIRED",
      });
    }
  }
  const totalWeight = config.categories.reduce((sum, category) => sum + category.weight, 0);
  if (totalWeight !== 100) {
    ctx.addIssue({ code: "custom", path: ["categories"], message: "CATEGORY_WEIGHT_TOTAL" });
  }

  const gradeLabels = new Set(config.gradeBands.map((band) => band.label.toLowerCase()));
  if (gradeLabels.size !== config.gradeBands.length) {
    ctx.addIssue({ code: "custom", path: ["gradeBands"], message: "DUPLICATE_GRADE_LABELS" });
  }
  const sortedThresholds = [...config.gradeBands]
    .map((band) => band.minPercent)
    .sort((a, b) => b - a);
  if (new Set(sortedThresholds).size !== sortedThresholds.length || sortedThresholds.at(-1) !== 0) {
    ctx.addIssue({ code: "custom", path: ["gradeBands"], message: "INVALID_GRADE_THRESHOLDS" });
  }
});

export type ClassroomAcademicConfig = z.infer<typeof classroomAcademicConfigSchema>;

export const DEFAULT_CLASSROOM_ACADEMIC_CONFIG: ClassroomAcademicConfig = {
  version: 1,
  academicYear: "",
  activeTermId: "term-1",
  terms: FIXED_CLASSROOM_TERMS.map((term) => ({ ...term })),
  categories: [
    { id: "coursework", name: "งานระหว่างเรียน", weight: 60 },
    { id: "assessment", name: "การประเมิน", weight: 40 },
  ],
  gradeBands: [
    { label: "A", minPercent: 80 },
    { label: "B+", minPercent: 75 },
    { label: "B", minPercent: 70 },
    { label: "C+", minPercent: 65 },
    { label: "C", minPercent: 60 },
    { label: "D+", minPercent: 55 },
    { label: "D", minPercent: 50 },
    { label: "F", minPercent: 0 },
  ],
  assignmentMappings: {},
  missingScorePolicy: "exclude",
  calculationStatus: "draft",
};

export function parseClassroomAcademicConfig(value: unknown): ClassroomAcademicConfig {
  const fixedTermIds = new Set(FIXED_CLASSROOM_TERMS.map((term) => term.id));
  const rawMappings = value && typeof value === "object" && !Array.isArray(value) && "assignmentMappings" in value
    ? value.assignmentMappings
    : {};
  const assignmentMappings = rawMappings && typeof rawMappings === "object" && !Array.isArray(rawMappings)
    ? Object.fromEntries(
        Object.entries(rawMappings).filter(([, mapping]) =>
          Boolean(
            mapping &&
            typeof mapping === "object" &&
            !Array.isArray(mapping) &&
            "termId" in mapping &&
            typeof mapping.termId === "string" &&
            fixedTermIds.has(mapping.termId as "term-1" | "term-2")
          )
        )
      )
    : {};
  const candidate = value && typeof value === "object" && !Array.isArray(value)
    ? {
        ...value,
        activeTermId:
          "activeTermId" in value && typeof value.activeTermId === "string" && fixedTermIds.has(value.activeTermId as "term-1" | "term-2")
            ? value.activeTermId
            : "term-1",
        terms: FIXED_CLASSROOM_TERMS.map((term) => ({ ...term })),
        assignmentMappings,
        missingScorePolicy: "missingScorePolicy" in value ? value.missingScorePolicy : "exclude",
        calculationStatus: "calculationStatus" in value ? value.calculationStatus : "draft",
      }
    : value;
  const result = classroomAcademicConfigSchema.safeParse(candidate);
  return result.success ? result.data : structuredClone(DEFAULT_CLASSROOM_ACADEMIC_CONFIG);
}
