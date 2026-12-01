import { beforeEach, describe, expect, it, vi } from "vitest";

const mockAuth = vi.fn();
const mockFindFirst = vi.fn();
const mockUpdate = vi.fn();

vi.mock("@/auth", () => ({ auth: mockAuth }));
vi.mock("@/lib/db", () => ({
  db: {
    classroom: {
      findFirst: mockFindFirst,
      update: mockUpdate,
    },
  },
}));

const validConfig = {
  version: 1,
  academicYear: "2570",
  activeTermId: "term-1",
  terms: [
    { id: "term-1", name: "ภาคเรียนที่ 1" },
    { id: "term-2", name: "ภาคเรียนที่ 2" },
  ],
  categories: [
    { id: "work", name: "Work", weight: 60 },
    { id: "exam", name: "Exam", weight: 40 },
  ],
  gradeBands: [
    { label: "A", minPercent: 80 },
    { label: "F", minPercent: 0 },
  ],
  assignmentMappings: {
    "assignment-1": { termId: "term-1", categoryId: "work" },
  },
  missingScorePolicy: "exclude",
  calculationStatus: "draft",
};

describe("classroom academic configuration route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuth.mockResolvedValue({ user: { id: "teacher-1", role: "TEACHER" } });
    mockFindFirst.mockResolvedValue({ assignments: [{ id: "assignment-1" }] });
  });

  it("returns a safe default for a classroom without saved configuration", async () => {
    mockFindFirst.mockResolvedValueOnce({ academicConfig: null });
    const route = await import("@/app/api/classrooms/[id]/academic-config/route");
    const response = await route.GET(new Request("http://localhost"), {
      params: Promise.resolve({ id: "class-1" }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual(expect.objectContaining({ version: 1, activeTermId: "term-1" }));
    expect(mockFindFirst).toHaveBeenCalledWith({
      where: { id: "class-1", teacherId: "teacher-1" },
      select: { academicConfig: true },
    });
  });

  it("rejects category weights that do not total 100 percent", async () => {
    const route = await import("@/app/api/classrooms/[id]/academic-config/route");
    const response = await route.PATCH(
      new Request("http://localhost", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...validConfig,
          categories: validConfig.categories.map((category) => ({ ...category, weight: 20 })),
        }),
      }),
      { params: Promise.resolve({ id: "class-1" }) }
    );

    expect(response.status).toBe(400);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("rejects attempts to add or rename fixed classroom terms", async () => {
    const route = await import("@/app/api/classrooms/[id]/academic-config/route");
    const response = await route.PATCH(
      new Request("http://localhost", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...validConfig,
          terms: [...validConfig.terms, { id: "term-3", name: "ภาคเรียนที่ 3" }],
        }),
      }),
      { params: Promise.resolve({ id: "class-1" }) }
    );

    expect(response.status).toBe(400);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("saves a validated versioned configuration for the owning teacher", async () => {
    mockUpdate.mockResolvedValueOnce({ academicConfig: validConfig });
    const route = await import("@/app/api/classrooms/[id]/academic-config/route");
    const response = await route.PATCH(
      new Request("http://localhost", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validConfig),
      }),
      { params: Promise.resolve({ id: "class-1" }) }
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(validConfig);
    expect(mockUpdate).toHaveBeenCalledWith({
      where: { id: "class-1", teacherId: "teacher-1" },
      data: { academicConfig: validConfig },
      select: { academicConfig: true },
    });
  });

  it("rejects mappings to assignments outside the classroom", async () => {
    mockFindFirst.mockResolvedValueOnce({ assignments: [] });
    const route = await import("@/app/api/classrooms/[id]/academic-config/route");
    const response = await route.PATCH(
      new Request("http://localhost", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validConfig),
      }),
      { params: Promise.resolve({ id: "class-1" }) }
    );

    expect(response.status).toBe(400);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("does not activate a formula without mapped work in the active term", async () => {
    const route = await import("@/app/api/classrooms/[id]/academic-config/route");
    const response = await route.PATCH(
      new Request("http://localhost", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...validConfig,
          assignmentMappings: {},
          calculationStatus: "active",
        }),
      }),
      { params: Promise.resolve({ id: "class-1" }) }
    );

    expect(response.status).toBe(400);
    expect(mockUpdate).not.toHaveBeenCalled();
  });
});
