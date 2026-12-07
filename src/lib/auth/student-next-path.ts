const DEFAULT_STUDENT_NEXT_PATH = "/student/access";

export function getSafeStudentNextPath(value: unknown): string {
  if (typeof value !== "string") return DEFAULT_STUDENT_NEXT_PATH;
  if (value === DEFAULT_STUDENT_NEXT_PATH) return value;
  if (/^\/student\/access\/(?:assignments|quiz|worksheet)\/[a-f\d]{24}$/i.test(value)) {
    return value;
  }
  return DEFAULT_STUDENT_NEXT_PATH;
}
