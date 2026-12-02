import { describe, expect, it } from "vitest";

import {
    buildClassroomBasicUpdateData,
    InvalidClassroomBasicUpdateError,
} from "@/lib/services/classroom-settings/update-classroom-basics";

describe("buildClassroomBasicUpdateData", () => {
    it("stores a canonical subject identifier", () => {
        expect(buildClassroomBasicUpdateData({ subjectId: "science_technology" })).toEqual({
            subjectId: "science_technology",
        });
    });

    it("clears an optional subject", () => {
        expect(buildClassroomBasicUpdateData({ subjectId: "" })).toEqual({ subjectId: null });
        expect(buildClassroomBasicUpdateData({ subjectId: null })).toEqual({ subjectId: null });
    });

    it("rejects a subject outside the canonical catalog", () => {
        expect(() => buildClassroomBasicUpdateData({ subjectId: "free-text-subject" })).toThrow(
            InvalidClassroomBasicUpdateError
        );
    });
});
