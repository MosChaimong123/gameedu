"use client";

import Link from "next/link";
import type { Classroom } from "@prisma/client";
import { ArrowRight, BookOpen, Users } from "lucide-react";
import { getThemeBgClass, getThemeBgStyle } from "@/lib/classroom-utils";
import { buildClassroomRoomIdentity, getClassroomGradeDisplay } from "@/lib/classroom-room-identity";
import { getCanonicalSubjectById } from "@/lib/curriculum/subject-catalog";
import { ClassroomManagementButton } from "./classroom-management-button";

interface ClassroomCardProps {
  classroom: Classroom & { _count?: { students: number } };
  studentCount?: number;
  lineGroups?: Array<{ id: string; name: string | null; lineGroupId: string }>;
}

export function ClassroomCard({ classroom, studentCount, lineGroups = [] }: ClassroomCardProps) {
  const count = studentCount ?? classroom._count?.students ?? 0;
  const identity = buildClassroomRoomIdentity(classroom);
  const grade = getClassroomGradeDisplay(classroom.grade, classroom.customGradeName);
  const canonicalSubject = classroom.subjectId ? getCanonicalSubjectById(classroom.subjectId as never) : null;
  const subject = classroom.customSubjectName || canonicalSubject?.displayNameTh || null;
  const academic = classroom.academicConfig && typeof classroom.academicConfig === "object" && !Array.isArray(classroom.academicConfig)
    ? classroom.academicConfig as Record<string, unknown>
    : null;
  const term = academic && typeof academic.activeTermId === "string"
    ? academic.activeTermId === "term-2" ? "ภาคเรียน 2" : "ภาคเรียน 1"
    : null;

  return (
    <article className="group relative overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-xl">
      <Link href={`/dashboard/classrooms/${classroom.id}`} className="block">
        <div className={`relative flex h-28 items-center justify-center overflow-hidden bg-gradient-to-br ${getThemeBgClass(classroom.theme)}`} style={getThemeBgStyle(classroom.theme)}>
          <div className="absolute -bottom-14 -left-10 h-36 w-36 rounded-full bg-black/10" />
          <div className="absolute -right-8 -top-10 h-28 w-28 rounded-full bg-white/10" />
          <div className="absolute left-4 top-4 flex items-center gap-1.5 rounded-full bg-black/20 px-3 py-1.5 text-xs font-bold text-white backdrop-blur-sm"><Users className="h-3.5 w-3.5" /> {count}</div>
          <div className="text-center text-white drop-shadow-sm"><div className="text-4xl font-black leading-none">{identity.primary}</div><div className="mt-1 text-xs font-bold tracking-wide text-white/80">{identity.secondary}</div></div>
        </div>
      </Link>
      <div className="p-5">
        <Link href={`/dashboard/classrooms/${classroom.id}`} className="block min-w-0 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
          <h2 className="truncate text-xl font-black text-slate-900 group-hover:text-indigo-600">{classroom.name}</h2>
        </Link>
        <Link href={`/dashboard/classrooms/${classroom.id}`} className="block rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
          <div className="mt-2 flex min-h-6 flex-wrap gap-2 text-xs font-semibold text-slate-600">
            {subject ? <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1"><BookOpen className="h-3.5 w-3.5" />{subject}</span> : null}
            {grade ? <span className="rounded-full bg-slate-100 px-2.5 py-1">{grade}{classroom.roomNumber ? `/${classroom.roomNumber}` : ""}</span> : null}
            {term ? <span className="rounded-full bg-slate-100 px-2.5 py-1">{term}</span> : null}
          </div>
        </Link>
        <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600" aria-label={`สถานะ LINE ห้อง ${classroom.name}`}>
          <p className="font-bold text-slate-800">LINE · {lineGroups.length > 0 ? "เชื่อมกลุ่มแล้ว" : "ยังไม่เชื่อมกลุ่ม"}</p>
          {lineGroups.map((group) => (
            <p key={group.id} className="mt-1 break-all">กลุ่ม: {group.name?.trim() || group.lineGroupId}</p>
          ))}
        </div>
        <div className="mt-4 flex items-center justify-between gap-3"><ClassroomManagementButton classroom={classroom} /></div>
        <Link href={`/dashboard/classrooms/${classroom.id}`} className="mt-3 flex items-center justify-between rounded-sm text-sm font-bold text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
          <span>เปิดห้องเรียน</span><ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
        </Link>
      </div>
    </article>
  );
}
