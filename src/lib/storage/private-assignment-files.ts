import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { inspectSubmissionFile } from "@/lib/assignment-submission-files";
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getPrivateAssignmentBucketName } from "@/lib/storage/r2-env";
import { getR2Client } from "@/lib/storage/r2-client";

const LOCAL_PRIVATE_ROOT = path.join(process.cwd(), ".private-assignment-uploads");

export function getAssignmentSubmissionObjectKey(input: { classId: string; assignmentId: string; studentId: string; fileId: string; extension: string }): string {
    return `assignment-submissions/${input.classId}/${input.assignmentId}/${input.studentId}/${input.fileId}${input.extension}`;
}

function assertLocalMode() {
    if (process.env.NODE_ENV === "production") throw new Error("PRIVATE_ASSIGNMENT_STORAGE_NOT_CONFIGURED");
}

function localPath(key: string) {
    const resolved = path.resolve(LOCAL_PRIVATE_ROOT, key);
    if (!resolved.startsWith(`${LOCAL_PRIVATE_ROOT}${path.sep}`)) throw new Error("PRIVATE_ASSIGNMENT_KEY_INVALID");
    return resolved;
}

export async function storePrivateAssignmentFile(key: string, bytes: Buffer, contentType: string) {
    const bucket = process.env.ASSIGNMENT_PRIVATE_R2_BUCKET?.trim();
    if (bucket) {
        if (getPrivateAssignmentBucketName() === process.env.R2_BUCKET_NAME?.trim()) throw new Error("PRIVATE_ASSIGNMENT_BUCKET_MUST_BE_SEPARATE");
        await getR2Client().send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: bytes, ContentType: contentType, CacheControl: "private, no-store" }));
        return;
    }
    assertLocalMode();
    const target = localPath(key);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, bytes, { flag: "wx" });
}

export async function verifyPrivateAssignmentFile(key: string, expectedSize: number, expectedType: string) {
    const bucket = process.env.ASSIGNMENT_PRIVATE_R2_BUCKET?.trim();
    if (bucket) {
        if (getPrivateAssignmentBucketName() === process.env.R2_BUCKET_NAME?.trim()) throw new Error("PRIVATE_ASSIGNMENT_BUCKET_MUST_BE_SEPARATE");
        const result = await getR2Client().send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
        return result.ContentLength === expectedSize && result.ContentType === expectedType;
    }
    assertLocalMode();
    const bytes = await readFile(localPath(key)).catch(() => null);
    return Boolean(bytes && bytes.byteLength === expectedSize && inspectSubmissionFile(bytes) === expectedType);
}

export async function readPrivateAssignmentFile(key: string): Promise<Buffer> {
    const bucket = process.env.ASSIGNMENT_PRIVATE_R2_BUCKET?.trim();
    if (bucket) {
        if (getPrivateAssignmentBucketName() === process.env.R2_BUCKET_NAME?.trim()) throw new Error("PRIVATE_ASSIGNMENT_BUCKET_MUST_BE_SEPARATE");
        const result = await getR2Client().send(new GetObjectCommand({ Bucket: bucket, Key: key }));
        if (!result.Body) throw new Error("PRIVATE_ASSIGNMENT_FILE_MISSING");
        return Buffer.from(await result.Body.transformToByteArray());
    }
    assertLocalMode();
    return readFile(localPath(key));
}

export async function deletePrivateAssignmentFile(key: string) {
    const bucket = process.env.ASSIGNMENT_PRIVATE_R2_BUCKET?.trim();
    if (bucket) {
        if (getPrivateAssignmentBucketName() === process.env.R2_BUCKET_NAME?.trim()) throw new Error("PRIVATE_ASSIGNMENT_BUCKET_MUST_BE_SEPARATE");
        await getR2Client().send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
        return;
    }
    assertLocalMode();
    const { rm } = await import("node:fs/promises");
    await rm(localPath(key), { force: true });
}

export function createAssignmentFileId() { return randomUUID(); }
export { getPrivateAssignmentBucketName };
