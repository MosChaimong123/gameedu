const GRADE_LABELS: Array<[RegExp, string]> = [
  [/^อ\./, "อนุบาล"],
  [/^ป\./, "ประถม"],
  [/^ม\./, "มัธยม"],
  [/^ปวช\./, "ปวช."],
  [/^ปวส\./, "ปวส."],
];

export type ClassroomRoomIdentityInput = {
  name: string;
  grade?: string | null;
  customGradeName?: string | null;
  roomNumber?: string | null;
};

export function buildClassroomRoomIdentity(input: ClassroomRoomIdentityInput) {
  const grade = (input.customGradeName || input.grade || "").trim();
  const roomNumber = (input.roomNumber || "").trim();
  const level = grade.replace(/^[^0-9]*([0-9]+).*$/, "$1");
  const levelLabel = GRADE_LABELS.find(([pattern]) => pattern.test(grade))?.[1] ?? grade;
  const initials = input.name.trim().split(/\s+/).map((part) => part[0]).join("").slice(0, 3).toUpperCase() || "ห้อง";

  if (grade && roomNumber && level && level !== grade) {
    return { primary: `${level}/${roomNumber}`, secondary: levelLabel, accessibleLabel: `${grade}/${roomNumber}` };
  }
  if (grade && roomNumber) {
    return { primary: roomNumber, secondary: grade, accessibleLabel: `${grade} ห้อง ${roomNumber}` };
  }
  if (grade) return { primary: grade, secondary: "ระดับชั้น", accessibleLabel: grade };
  if (roomNumber) return { primary: roomNumber, secondary: "ห้อง", accessibleLabel: `ห้อง ${roomNumber}` };
  return { primary: initials, secondary: "ห้องเรียน", accessibleLabel: input.name };
}

export function getClassroomGradeDisplay(grade?: string | null, customGradeName?: string | null) {
  return (customGradeName || grade || "").trim() || null;
}

