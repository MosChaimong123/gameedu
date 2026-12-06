export function normalizeClassroomJoinCode(value: string) {
    return value.replace(/[\s-]/g, "").toUpperCase();
}

export function isClassroomJoinCode(value: string) {
    return /^[2-9A-HJ-NP-Z]{8}$/.test(normalizeClassroomJoinCode(value));
}
