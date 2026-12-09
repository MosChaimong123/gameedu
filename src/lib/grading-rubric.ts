export type GradingRubricCriterion = { title: string; description: string; points: number };
export type GradingRubric = { version: number; criteria: GradingRubricCriterion[]; aiSettings?: { showFeedbackToStudent: boolean; language: "th" | "en"; thaiEnding: "neutral" | "khrap" | "kha"; allowDecimal: boolean } };

export function parseGradingRubric(value: unknown, maxScore: number): GradingRubric | null | undefined {
    if (value == null) return null;
    if (!value || typeof value !== "object") return undefined;
    const raw = value as { version?: unknown; criteria?: unknown; aiSettings?: unknown };
    if (raw.version !== 1 || !Array.isArray(raw.criteria) || raw.criteria.length > 20 || (raw.criteria.length === 0 && !raw.aiSettings)) return undefined;
    const settings = raw.aiSettings as Record<string, unknown> | null | undefined;
    if (raw.aiSettings === null) return undefined;
    if (settings && (typeof settings !== "object" || typeof settings.showFeedbackToStudent !== "boolean"
        || !["th", "en"].includes(String(settings.language)) || !["neutral", "khrap", "kha"].includes(String(settings.thaiEnding))
        || typeof settings.allowDecimal !== "boolean")) return undefined;
    const criteria: GradingRubricCriterion[] = [];
    for (const candidate of raw.criteria) {
        if (!candidate || typeof candidate !== "object") return undefined;
        const item = candidate as Record<string, unknown>;
        if (typeof item.title !== "string" || !item.title.trim() || item.title.length > 120) return undefined;
        if (typeof item.description !== "string" || item.description.length > 500) return undefined;
        if (typeof item.points !== "number" || !Number.isInteger(item.points) || item.points < 1) return undefined;
        criteria.push({ title: item.title.trim(), description: item.description.trim(), points: item.points });
    }
    return (criteria.length === 0 || criteria.reduce((sum, item) => sum + item.points, 0) === maxScore)
        ? { version: 1, criteria, ...(settings ? { aiSettings: { showFeedbackToStudent: settings.showFeedbackToStudent as boolean, language: settings.language as "th" | "en", thaiEnding: settings.thaiEnding as "neutral" | "khrap" | "kha", allowDecimal: settings.allowDecimal as boolean } } : {}) } : undefined;
}
