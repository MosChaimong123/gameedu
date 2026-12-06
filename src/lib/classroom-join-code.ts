import { randomInt } from "node:crypto";
export { isClassroomJoinCode, normalizeClassroomJoinCode } from "./classroom-join-code-format";

const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

export function createClassroomJoinCode() {
    return Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
}
