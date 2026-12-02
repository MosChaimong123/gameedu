import { describe, expect, it } from "vitest";
import { formatPointHistoryReason } from "@/lib/point-history-reason";

describe("formatPointHistoryReason", () => {
    it("preserves a non-game point history reason", () => {
        expect(formatPointHistoryReason("Teacher bonus", (key) => key)).toBe("Teacher bonus");
    });
});
