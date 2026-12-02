import { describe, expect, it } from "vitest";
import { buildClassroomRoomIdentity } from "@/lib/classroom-room-identity";

describe("buildClassroomRoomIdentity", () => {
  it("renders the selected minimal room-number identity", () => {
    expect(buildClassroomRoomIdentity({ name: "ฟิสิกส์", grade: "ม.1", roomNumber: "13" })).toEqual({
      primary: "1/13", secondary: "มัธยม", accessibleLabel: "ม.1/13",
    });
  });

  it("falls back to classroom initials when grade and room are missing", () => {
    expect(buildClassroomRoomIdentity({ name: "Physics Lab" }).primary).toBe("PL");
  });
});
