import path from "node:path";

export const MAX_SUBMISSION_FILES = 5;
export const MAX_SUBMISSION_TOTAL_BYTES = 20 * 1024 * 1024;
export const SUBMISSION_FILE_TYPES = {
    "image/jpeg": { extension: ".jpg", maxBytes: 5 * 1024 * 1024 },
    "image/png": { extension: ".png", maxBytes: 5 * 1024 * 1024 },
    "image/webp": { extension: ".webp", maxBytes: 5 * 1024 * 1024 },
    "application/pdf": { extension: ".pdf", maxBytes: 10 * 1024 * 1024 },
} as const;

export type AssignmentSubmissionFile = {
    id: string;
    name: string;
    contentType: keyof typeof SUBMISSION_FILE_TYPES;
    size: number;
};

export function inspectSubmissionFile(bytes: Uint8Array): keyof typeof SUBMISSION_FILE_TYPES | null {
    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
    if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return "image/png";
    if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "image/webp";
    if (bytes.length >= 5 && new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-") return "application/pdf";
    return null;
}

export function sanitizeSubmissionFileName(name: string): string {
    const base = path.basename(name).replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 160);
    return base || "ไฟล์แนบ";
}

export function parseSubmissionFiles(value: unknown): AssignmentSubmissionFile[] | null {
    if (value === undefined) return [];
    if (!Array.isArray(value) || value.length > MAX_SUBMISSION_FILES) return null;
    const files: AssignmentSubmissionFile[] = [];
    const ids = new Set<string>();
    let total = 0;
    for (const raw of value) {
        if (!raw || typeof raw !== "object") return null;
        const item = raw as Record<string, unknown>;
        if (typeof item.id !== "string" || !/^[0-9a-f-]{36}$/i.test(item.id) || ids.has(item.id)) return null;
        if (typeof item.name !== "string" || item.name.length < 1 || item.name.length > 160) return null;
        if (typeof item.contentType !== "string" || !(item.contentType in SUBMISSION_FILE_TYPES)) return null;
        if (typeof item.size !== "number" || !Number.isInteger(item.size) || item.size < 1 || item.size > SUBMISSION_FILE_TYPES[item.contentType as keyof typeof SUBMISSION_FILE_TYPES].maxBytes) return null;
        ids.add(item.id);
        total += item.size;
        files.push({ id: item.id, name: sanitizeSubmissionFileName(item.name), contentType: item.contentType as keyof typeof SUBMISSION_FILE_TYPES, size: item.size });
    }
    return total <= MAX_SUBMISSION_TOTAL_BYTES ? files : null;
}
