import type { PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import { canonicalSubjectIdSchema } from "@/lib/curriculum/subject-catalog";
import { parseQuizReviewModeFromRequest } from "@/lib/quiz-review-policy";
import { classroomSettingsSchema, normalizeOptionalText } from "@/lib/classroom-settings-schema";

export type ClassroomBasicUpdateInput = {
    name?: string;
    grade?: string | null;
    customGradeName?: string | null;
    roomNumber?: string | null;
    subjectId?: string | null;
    customSubjectName?: string | null;
    image?: string | null;
    emoji?: string | null;
    theme?: string | null;
    quizReviewMode?: string | null;
};

type UpdateClassroomBasicsArgs = {
    classroomId: string;
    teacherId: string;
    body: ClassroomBasicUpdateInput;
};

type UpdateClassroomBasicsDeps = {
    db: PrismaClient;
};

export class InvalidClassroomBasicUpdateError extends Error {
    constructor(message = "Invalid classroom update") {
        super(message);
        this.name = "InvalidClassroomBasicUpdateError";
    }
}

export function buildClassroomBasicUpdateData(
    body: ClassroomBasicUpdateInput
): ClassroomBasicUpdateInput {
    const updateData: ClassroomBasicUpdateInput = {};

    if (body.name !== undefined) {
        const name = body.name.trim();
        if (!name || name.length > 120) throw new InvalidClassroomBasicUpdateError("Invalid name");
        updateData.name = name;
    }
    if (body.grade !== undefined) updateData.grade = normalizeOptionalText(body.grade);
    if (body.customGradeName !== undefined) updateData.customGradeName = normalizeOptionalText(body.customGradeName);
    if (body.roomNumber !== undefined) {
        const roomNumber = normalizeOptionalText(body.roomNumber);
        if (roomNumber && (roomNumber.length > 16 || /[\u0000-\u001F\u007F]/.test(roomNumber))) {
            throw new InvalidClassroomBasicUpdateError("Invalid roomNumber");
        }
        updateData.roomNumber = roomNumber;
    }
    if (body.subjectId !== undefined) {
        if (body.subjectId === null || body.subjectId === "") {
            updateData.subjectId = null;
        } else {
            const parsedSubject = canonicalSubjectIdSchema.safeParse(body.subjectId);
            if (!parsedSubject.success) {
                throw new InvalidClassroomBasicUpdateError("Invalid subjectId");
            }
            updateData.subjectId = parsedSubject.data;
        }
    }
    if (body.customSubjectName !== undefined) {
        const customSubjectName = normalizeOptionalText(body.customSubjectName);
        if (customSubjectName && customSubjectName.length > 120) {
            throw new InvalidClassroomBasicUpdateError("Invalid customSubjectName");
        }
        updateData.customSubjectName = customSubjectName;
    }
    if (body.image !== undefined) updateData.image = body.image;
    if (body.emoji !== undefined) updateData.emoji = body.emoji;
    if (body.theme !== undefined) updateData.theme = body.theme;
    if (body.quizReviewMode !== undefined) {
        const parsed = parseQuizReviewModeFromRequest(body.quizReviewMode);
        if (!parsed.ok) {
            throw new InvalidClassroomBasicUpdateError("Invalid quizReviewMode");
        }
        if (parsed.value !== undefined) {
            updateData.quizReviewMode = parsed.value;
        }
    }

    const nextSubjectId = updateData.subjectId !== undefined ? updateData.subjectId : body.subjectId;
    const nextCustomSubject = updateData.customSubjectName !== undefined ? updateData.customSubjectName : body.customSubjectName;
    if (nextSubjectId && nextCustomSubject) {
        throw new InvalidClassroomBasicUpdateError("subjectId and customSubjectName are mutually exclusive");
    }

    if (body.name !== undefined && body.theme !== undefined) {
        const parsed = classroomSettingsSchema.safeParse({
            name: updateData.name,
            grade: updateData.grade ?? null,
            customGradeName: updateData.customGradeName ?? null,
            roomNumber: updateData.roomNumber ?? null,
            subjectId: updateData.subjectId ?? null,
            customSubjectName: updateData.customSubjectName ?? null,
            theme: updateData.theme,
        });
        if (!parsed.success) throw new InvalidClassroomBasicUpdateError(parsed.error.issues[0]?.message);
    }

    return updateData;
}

export async function updateClassroomBasics(
    args: UpdateClassroomBasicsArgs,
    deps: UpdateClassroomBasicsDeps = { db }
) {
    const updateData = buildClassroomBasicUpdateData(args.body);

    return deps.db.classroom.update({
        where: {
            id: args.classroomId,
            teacherId: args.teacherId,
        },
        data: updateData,
    });
}
