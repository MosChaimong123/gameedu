"use client";

import { useCallback, useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useToast } from "@/components/ui/use-toast";
import {
    Plus, X, Star, Eye, EyeOff, Edit, Trash2, GripVertical,
    Settings2, CheckSquare, BookOpen, Save, XCircle
} from "lucide-react";
import { Assignment } from "@prisma/client";
import {
    assignmentTypeBadgeClassName,
    dbAssignmentTypeToFormType,
    type AssignmentFormType,
} from "@/lib/assignment-type";
import { useLanguage } from "@/components/providers/language-provider";
import { assignmentFormTypeLabel } from "@/lib/assignment-form-type-label";
import { parseStudentTextSubmissionContent } from "@/lib/line-bot/submission-content";
import { parseGradingRubric } from "@/lib/grading-rubric";
import {
    formatDeadlineDisplayTh,
    fromDatetimeLocalToIso,
    isAssignmentDeadlinePast,
    toDatetimeLocalValue,
} from "@/lib/datetime-local";
import { cn } from "@/lib/utils";
import { WorksheetMediaPickerPanel } from "@/components/classroom/worksheet-media-picker-panel";
import { getThemeBgStyle, getThemeHorizontalBgClass } from "@/lib/classroom-utils";
import {
    getLocalizedErrorMessageFromResponse,
    tryLocalizeFetchNetworkFailureMessage,
} from "@/lib/ui-error-messages";
import {
    DndContext,
    closestCenter,
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors,
    DragEndEvent,
} from "@dnd-kit/core";
import {
    SortableContext,
    sortableKeyboardCoordinates,
    useSortable,
    verticalListSortingStrategy,
    arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
    buildDefaultWorksheetData,
    type WorksheetData,
    validateWorksheetData,
} from "@/lib/worksheet-schema";
import {
    countWorksheetItems,
    hasWorksheetBackgrounds,
    parseWorksheetDataFromAssignmentPayload,
    sumWorksheetMaxScore,
} from "@/lib/worksheet-assignment";
import {
    createTeachingMediaReference,
    normalizeTeachingMediaReferences,
    type TeachingMediaReference,
} from "@/lib/teaching-media-reference";

interface AddAssignmentDialogProps {
    classId: string;
    /** Classroom theme gradient (preset Tailwind stops or custom:hex,hex). */
    theme?: string | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onAdded: (assignments: Assignment[]) => void;
    assignments: Assignment[];
    students?: Array<{ submissions: Array<{ assignmentId: string; content: string | null }> }>;
}

type ChecklistValue = { text: string; points: number };
type RubricCriterion = { title: string; description: string; points: number };
type ScoreBand = { min: number; max: number; description: string };
function defaultScoreBands(maxScore: number): ScoreBand[] {
    if (maxScore < 3) return [{ min: 0, max: 0, description: "" }, { min: 1, max: maxScore, description: "" }];
    const first = Math.max(1, Math.round(maxScore * 0.3));
    const second = Math.max(first + 1, Math.min(maxScore - 1, Math.round(maxScore * 0.6)));
    return [{ min: 0, max: 0, description: "" }, { min: 1, max: first, description: "" }, { min: first + 1, max: second, description: "" }, { min: second + 1, max: maxScore, description: "" }];
}

type QuestionSetOption = { id: string; title: string; questions: unknown };
type SavedAssignmentSet = { id: string; name: string; count: number; createdAt: string };

function questionCount(questions: unknown): number {
    return Array.isArray(questions) ? questions.length : 0;
}

const QUIZ_SET_NONE = "__none__";

// --- Sortable Assignment List Item ---
function SortableItem({
    a,
    onEdit,
    onToggleVisible,
    onDelete,
    visibilityLoading,
    submissionCount = 0,
    pendingCount = 0,
}: {
    a: Assignment;
    onEdit: (a: Assignment) => void;
    onToggleVisible: (id: string, visible: boolean) => void;
    onDelete: (id: string) => void;
    visibilityLoading: string | null;
    submissionCount?: number;
    pendingCount?: number;
}) {
    const { t, language } = useLanguage();
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
        useSortable({ id: a.id });

    const formType = dbAssignmentTypeToFormType(a.type);
    const deadlineStr = formatDeadlineDisplayTh(a.deadline);
    const deadlinePast = isAssignmentDeadlinePast(a.deadline);

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
    };

    return (
        <div
            ref={setNodeRef}
            style={style}
            className={`flex items-center bg-white p-3 md:p-4 rounded-xl shadow-sm border gap-3 md:gap-4 transition-all hover:border-slate-300 hover:shadow-md group ${
                !a.visible ? "opacity-60 border-dashed border-slate-200" : "border-slate-200"
            }`}
        >
            <div
                {...listeners}
                {...attributes}
                className="cursor-grab active:cursor-grabbing text-slate-300 hover:text-slate-500 touch-none shrink-0"
            >
                <GripVertical className="w-5 h-5" />
            </div>
            <div
                className={`w-12 h-12 shrink-0 rounded-full flex items-center justify-center text-white ${
                    formType === "score"
                        ? "bg-[#3b82f6]"
                        : formType === "checklist"
                          ? "bg-[#10b981]"
                          : formType === "quiz"
                            ? "bg-[#ca8a04]"
                            : "bg-[#eab308]"
                }`}
            >
                {formType === "score" ? (
                    <Star className="w-6 h-6 fill-current" />
                ) : formType === "checklist" ? (
                    <CheckSquare className="w-6 h-6" />
                ) : (
                    <BookOpen className="w-6 h-6" />
                )}
            </div>
            <div className="flex-1 min-w-0">
                <div className="font-bold text-slate-800 text-base md:text-lg truncate">{a.name}</div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-500">
                        {t("maxScore", { score: a.maxScore })}
                    </span>
                    <span
                        className={cn(
                            "rounded-full border px-2 py-0.5 text-[10px] font-black uppercase tracking-wide",
                            assignmentTypeBadgeClassName(formType)
                        )}
                    >
                        {assignmentFormTypeLabel(t, formType)}
                    </span>
                    <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-bold", a.visible ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600")}>
                        {a.visible ? (language === "th" ? "แสดงให้นักเรียน" : "Visible to students") : (language === "th" ? "ซ่อนอยู่" : "Hidden")}
                    </span>
                    {deadlineStr ? (
                        <span
                            className={cn(
                                "text-[10px] font-bold",
                                deadlinePast ? "text-red-600" : "text-amber-700"
                            )}
                        >
                            {t("classroomTableDuePrefix")} {deadlineStr}
                        </span>
                    ) : null}
                </div>
                {a.description?.trim() ? (
                    <p className="mt-1 line-clamp-2 text-[11px] font-medium leading-snug text-slate-500">
                        {a.description.trim()}
                    </p>
                ) : null}
                <div className="mt-1 flex flex-wrap gap-2 text-[11px] font-semibold">
                    <span className="text-slate-600">{language === "th" ? `ส่งแล้ว ${submissionCount}` : `Submitted ${submissionCount}`}</span>
                    <span className={pendingCount ? "text-amber-700" : "text-emerald-700"}>{language === "th" ? `รอตรวจ ${pendingCount}` : `Pending review ${pendingCount}`}</span>
                </div>
            </div>
            <div className="flex flex-col sm:flex-row items-center gap-1 sm:gap-2 text-slate-400 opacity-100 sm:opacity-50 group-hover:opacity-100 transition-opacity shrink-0">
                <Button
                    variant="ghost"
                    size="icon"
                    title={a.visible ? t("assignmentHideFromStudents") : t("assignmentShowToStudents")}
                    className={`h-10 min-h-[44px] w-10 min-w-[44px] touch-manipulation sm:h-8 sm:min-h-0 sm:w-8 sm:min-w-0 ${a.visible ? "hover:text-orange-500 hover:bg-orange-50" : "text-slate-400 hover:text-green-600 hover:bg-green-50"}`}
                    onClick={() => onToggleVisible(a.id, !a.visible)}
                    disabled={visibilityLoading === a.id}
                >
                    {a.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                </Button>
                <Button
                    variant="ghost"
                    size="icon"
                    title={t("assignmentEditTooltip")}
                    className="h-10 min-h-[44px] w-10 min-w-[44px] touch-manipulation hover:bg-amber-50 hover:text-amber-600 sm:h-8 sm:min-h-0 sm:w-8 sm:min-w-0"
                    onClick={() => onEdit(a)}
                >
                    <Edit className="w-4 h-4" />
                </Button>
                <Button
                    variant="ghost"
                    size="icon"
                    title={t("assignmentDeleteTooltip")}
                    className="h-10 min-h-[44px] w-10 min-w-[44px] touch-manipulation hover:bg-red-50 hover:text-red-600 sm:h-8 sm:min-h-0 sm:w-8 sm:min-w-0"
                    onClick={() => onDelete(a.id)}
                >
                    <Trash2 className="w-4 h-4" />
                </Button>
            </div>
        </div>
    );
}

// --- Main Dialog Component ---
const QUIZ_REVIEW_INHERIT = "inherit";

export function AddAssignmentDialog({
    classId,
    theme = "",
    open,
    onOpenChange,
    onAdded,
    assignments: initialAssignments,
    students = [],
}: AddAssignmentDialogProps) {
    const { t, language } = useLanguage();
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);
    const [deleteId, setDeleteId] = useState<string | null>(null);
    const [visibilityLoading, setVisibilityLoading] = useState<string | null>(null);

    // Local list state (for drag-reorder optimistic UI)
    const [localAssignments, setLocalAssignments] = useState<Assignment[]>(initialAssignments);
    const [assignmentSets, setAssignmentSets] = useState<SavedAssignmentSet[]>([]);
    const [showSetPanel, setShowSetPanel] = useState(false);
    const [assignmentSetName, setAssignmentSetName] = useState("");
    const [setBusy, setSetBusy] = useState(false);

    useEffect(() => {
        if (!open) return;
        setLocalAssignments(initialAssignments);
    }, [open, initialAssignments]);

    useEffect(() => {
        if (!open) return;
        let cancelled = false;
        fetch(`/api/classrooms/${classId}/assignment-sets`)
            .then(async (response) => response.ok ? response.json() : Promise.reject(response))
            .then((data: { sets?: SavedAssignmentSet[] }) => { if (!cancelled) setAssignmentSets(data.sets ?? []); })
            .catch(() => { if (!cancelled) setAssignmentSets([]); });
        return () => { cancelled = true; };
    }, [open, classId]);

    const saveAssignmentSet = async () => {
        if (!assignmentSetName.trim()) return;
        setSetBusy(true);
        try {
            const response = await fetch(`/api/classrooms/${classId}/assignment-sets`, {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "save", name: assignmentSetName.trim() }),
            });
            if (!response.ok) throw new Error(await getLocalizedErrorMessageFromResponse(response, "toastAssignmentSaveFailCreateDesc", t, language));
            const data = await response.json() as { set: SavedAssignmentSet };
            setAssignmentSets((current) => [...current, data.set]);
            setAssignmentSetName("");
            toast({ title: language === "th" ? "บันทึกชุดภารกิจแล้ว" : "Assignment set saved" });
        } catch (error) {
            toast({ title: error instanceof Error ? error.message : "บันทึกชุดภารกิจไม่สำเร็จ", variant: "destructive" });
        } finally { setSetBusy(false); }
    };

    const applyAssignmentSet = async (setId: string) => {
        setSetBusy(true);
        try {
            const response = await fetch(`/api/classrooms/${classId}/assignment-sets`, {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "apply", setId }),
            });
            if (!response.ok) throw new Error(await getLocalizedErrorMessageFromResponse(response, "toastAssignmentSaveFailCreateDesc", t, language));
            const data = await response.json() as { assignments: Assignment[] };
            const next = [...localAssignments, ...data.assignments];
            setLocalAssignments(next);
            onAdded(next);
            setShowSetPanel(false);
            toast({ title: language === "th" ? `เพิ่ม ${data.assignments.length} ภารกิจแล้ว` : `Added ${data.assignments.length} assignments` });
        } catch (error) {
            toast({ title: error instanceof Error ? error.message : "นำชุดภารกิจมาใช้ไม่สำเร็จ", variant: "destructive" });
        } finally { setSetBusy(false); }
    };

    useEffect(() => {
        if (!open) return;
        let cancelled = false;
        (async () => {
            try {
                const res = await fetch("/api/sets");
                if (!res.ok) return;
                const data = (await res.json()) as unknown;
                if (cancelled) return;
                setQuestionSets(Array.isArray(data) ? (data as QuestionSetOption[]) : []);
            } catch {
                if (!cancelled) setQuestionSets([]);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [open]);

    // Form State
    const [editId, setEditId] = useState<string | null>(null); // null = create mode
    const [showForm, setShowForm] = useState(false);
    const [name, setName] = useState("");
    const [type, setType] = useState<AssignmentFormType>("score");
    const [maxScore, setMaxScore] = useState(10);
    const [passScore, setPassScore] = useState("");
    const [checklists, setChecklists] = useState<{ text: string, points: number }[]>([{ text: "", points: 1 }]);
    const [gradingRubric, setGradingRubric] = useState<RubricCriterion[]>([]);
    const [showAiSettings, setShowAiSettings] = useState(false);
    const [aiSettings, setAiSettings] = useState({ showFeedbackToStudent: false, language: "th" as "th" | "en", thaiEnding: "neutral" as "neutral" | "khrap" | "kha", allowDecimal: false });
    const [rubricInstructions, setRubricInstructions] = useState("");
    const [scoreBands, setScoreBands] = useState<ScoreBand[]>(defaultScoreBands(10));
    const [generatingRubric, setGeneratingRubric] = useState(false);
    const orderedBands = [...scoreBands].sort((a, b) => a.min - b.min);
    const scoreBandsValid = orderedBands[0]?.min === 0 && orderedBands.at(-1)?.max === maxScore
        && orderedBands.every((band, index) => Number.isInteger(band.min) && Number.isInteger(band.max) && band.max >= band.min && (index === 0 || band.min === orderedBands[index - 1].max + 1));
    const [description, setDescription] = useState("");
    const [deadlineLocal, setDeadlineLocal] = useState("");
    const [quizSetId, setQuizSetId] = useState("");
    const [quizReviewPolicy, setQuizReviewPolicy] = useState<string>(QUIZ_REVIEW_INHERIT);
    const [quizTimeLimitMinutes, setQuizTimeLimitMinutes] = useState("");
    const [questionSets, setQuestionSets] = useState<QuestionSetOption[]>([]);
    const [worksheetData, setWorksheetData] = useState<WorksheetData>(buildDefaultWorksheetData());
    const [worksheetMediaId, setWorksheetMediaId] = useState("");
    const [mediaReferences, setMediaReferences] = useState<TeachingMediaReference[]>([]);
    const isLegacyEdit = Boolean(editId && (type === "quiz" || type === "worksheet"));

    const resetForm = useCallback(() => {
        setEditId(null);
        setName("");
        setType("score");
        setMaxScore(10);
        setPassScore("");
        setChecklists([{ text: "", points: 1 }]);
        setGradingRubric([]);
        setShowAiSettings(false);
        setAiSettings({ showFeedbackToStudent: false, language: "th", thaiEnding: "neutral", allowDecimal: false });
        setRubricInstructions("");
        setScoreBands(defaultScoreBands(10));
        setDescription("");
        setDeadlineLocal("");
        setQuizSetId("");
        setQuizReviewPolicy(QUIZ_REVIEW_INHERIT);
        setQuizTimeLimitMinutes("");
        setWorksheetData(buildDefaultWorksheetData());
        setWorksheetMediaId("");
        setMediaReferences([]);
    }, []);

    const resolveMutationFailureDescription = (
        error: unknown,
        fallbackTranslationKey: string
    ) => {
        const raw = error instanceof Error ? error.message : null;
        return (
            tryLocalizeFetchNetworkFailureMessage(raw, t) ??
            raw ??
            t(fallbackTranslationKey)
        );
    };

    /** Reset form when modal closes so checklist mode does not stick. */
    useEffect(() => {
        if (!open) {
            resetForm();
            setShowForm(false);
        }
    }, [open, resetForm]);

    const startEdit = (a: Assignment) => {
        setShowForm(true);
        setEditId(a.id);
        setName(a.name);
        const formType = dbAssignmentTypeToFormType(a.type);
        setType(formType);
        setMaxScore(a.maxScore);
        setPassScore(a.passScore?.toString() ?? "");
        const savedRubric = (a as Assignment & { gradingRubric?: unknown }).gradingRubric;
        setGradingRubric(parseGradingRubric(savedRubric, a.maxScore)?.criteria ?? []);
        setAiSettings(parseGradingRubric(savedRubric, a.maxScore)?.aiSettings ?? { showFeedbackToStudent: false, language: "th", thaiEnding: "neutral", allowDecimal: false });

        const rawChecklists = a.checklists as unknown;
        if (formType === "checklist" && Array.isArray(rawChecklists)) {
            if (rawChecklists.length > 0 && typeof rawChecklists[0] === "object") {
                setChecklists(rawChecklists as ChecklistValue[]);
            } else {
                setChecklists(rawChecklists.map((text) => ({ text: String(text), points: 1 })));
            }
        } else {
            setChecklists([{ text: "", points: 1 }]);
        }

        setDescription(a.description?.trim() ? a.description : "");
        setMediaReferences(
            normalizeTeachingMediaReferences((a as unknown as { mediaReferences?: unknown }).mediaReferences)
        );
        setDeadlineLocal(toDatetimeLocalValue(a.deadline));
        setQuizSetId(a.quizSetId ?? "");
        const parsedWorksheet = parseWorksheetDataFromAssignmentPayload(a.quizData);
        setWorksheetData(parsedWorksheet ?? buildDefaultWorksheetData());
        setWorksheetMediaId("");
        const arm = a.quizReviewMode;
        if (arm === "never" || arm === "end_only") {
            setQuizReviewPolicy(arm);
        } else {
            setQuizReviewPolicy(QUIZ_REVIEW_INHERIT);
        }
        const limit = (a as Assignment & { timeLimitMinutes?: number | null }).timeLimitMinutes;
        setQuizTimeLimitMinutes(limit != null && limit > 0 ? String(limit) : "");
    };

    const handleAddChecklist = () => setChecklists([...checklists, { text: "", points: 1 }]);
    const handleRemoveChecklist = (index: number) =>
        setChecklists(checklists.filter((_, i) => i !== index));
    const handleChecklistChange = (index: number, field: 'text' | 'points', value: string | number) => {
        const next = [...checklists];
        next[index] = { ...next[index], [field]: value };
        setChecklists(next);
    };

    const generateScoreBandDescriptions = async () => {
        const sorted = [...scoreBands].sort((a, b) => a.min - b.min);
        if (!name.trim() || !rubricInstructions.trim() || maxScore < 1 || sorted[0]?.min !== 0
            || sorted.at(-1)?.max !== maxScore || sorted.some((band, index) => !Number.isInteger(band.min) || !Number.isInteger(band.max) || band.max < band.min || (index > 0 && band.min !== sorted[index - 1].max + 1))) {
            toast({ title: "กรอกข้อมูลเกณฑ์ให้ครบ", description: "ระบุชื่องาน วิธีให้คะแนน และช่วงคะแนนที่ต่อเนื่องตั้งแต่ 0 ถึงคะแนนเต็ม", variant: "destructive" });
            return;
        }
        setGeneratingRubric(true);
        try {
            const response = await fetch(`/api/classrooms/${classId}/assignments/rubric-suggest`, {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name: name.trim(), instructions: rubricInstructions.trim(), maxScore, bands: sorted.map(({ min, max }) => ({ min, max })) }),
            });
            if (!response.ok) throw new Error("RUBRIC_GENERATION_FAILED");
            const data = await response.json() as { bands: ScoreBand[] };
            setScoreBands(data.bands);
        } catch {
            toast({ title: "AI ยังสร้างเกณฑ์ไม่ได้", description: "กรุณาลองใหม่หรือเขียนเกณฑ์เอง", variant: "destructive" });
        } finally { setGeneratingRubric(false); }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim()) {
            toast({
                title: t("toastAssignmentIncompleteTitle"),
                description: t("toastAssignmentNameRequiredDesc"),
                variant: "destructive",
            });
            return;
        }
        const validChecklists = checklists.filter((c) => c.text.trim().length > 0);
        if (type === "checklist" && validChecklists.length === 0) {
            toast({
                title: t("toastAssignmentIncompleteTitle"),
                description: t("toastAssignmentChecklistRequiredDesc"),
                variant: "destructive",
            });
            return;
        }
        const activeRubric = type === "homework" ? gradingRubric : [];
        if (activeRubric.some((item) => !item.title.trim() || !Number.isInteger(item.points) || item.points <= 0) ||
            (activeRubric.length > 0 && activeRubric.reduce((sum, item) => sum + item.points, 0) !== maxScore)) {
            toast({ title: t("toastAssignmentIncompleteTitle"), description: "คะแนนเกณฑ์ต้องเป็นจำนวนบวกและรวมเท่าคะแนนเต็มของงาน", variant: "destructive" });
            return;
        }

        let calculatedMaxScore =
            type === "checklist"
                ? validChecklists.reduce((sum, item) => sum + (item.points || 0), 0)
                : maxScore;

        if (type === "quiz") {
            const sel = questionSets.find((s) => s.id === quizSetId);
            const n = questionCount(sel?.questions);
            if (!quizSetId || n === 0) {
                toast({
                    title: t("toastAssignmentIncompleteTitle"),
                    description: t("toastAssignmentQuizSetRequiredDesc"),
                    variant: "destructive",
                });
                return;
            }
            calculatedMaxScore = n;
        }

        if (type === "worksheet") {
            const hasItems = countWorksheetItems(worksheetData) > 0;
            const hasBackgrounds = hasWorksheetBackgrounds(worksheetData);
            const worksheetValid = validateWorksheetData(worksheetData).ok;
            if (!hasItems || !hasBackgrounds || !worksheetValid) {
                toast({
                    title: t("toastAssignmentIncompleteTitle"),
                    description: t("toastAssignmentWorksheetRequiredDesc"),
                    variant: "destructive",
                });
                return;
            }
            calculatedMaxScore = sumWorksheetMaxScore(worksheetData);
        }

        const deadlineIso = fromDatetimeLocalToIso(deadlineLocal);

        setLoading(true);
        try {
            const payload: Record<string, unknown> = {
                name,
                type,
                maxScore: calculatedMaxScore,
                passScore: type === "quiz" ? null : passScore ? parseInt(passScore, 10) : null,
                checklists: type === "checklist" ? validChecklists : [],
                gradingRubric: type === "homework" ? { version: 1, criteria: activeRubric, aiSettings } : null,
                description: description.trim() ? description.trim() : null,
                deadline: deadlineIso,
                mediaReferences,
            };
            if (type === "quiz") {
                payload.quizSetId = quizSetId;
                payload.quizReviewMode =
                    quizReviewPolicy === QUIZ_REVIEW_INHERIT ? null : quizReviewPolicy;
                const limitRaw = quizTimeLimitMinutes.trim();
                payload.timeLimitMinutes =
                    limitRaw.length > 0 ? parseInt(limitRaw, 10) : null;
            }
            if (type === "worksheet") {
                payload.worksheetData = worksheetData;
                payload.passScore = passScore ? parseInt(passScore, 10) : null;
            }

            let res: Response;
            if (editId) {
                res = await fetch(`/api/classrooms/${classId}/assignments/${editId}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload),
                });
            } else {
                res = await fetch(`/api/classrooms/${classId}/assignments`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload),
                });
            }

            if (!res.ok) {
                throw new Error(
                    await getLocalizedErrorMessageFromResponse(
                        res,
                        editId
                            ? "toastAssignmentSaveFailUpdateDesc"
                            : "toastAssignmentSaveFailCreateDesc",
                        t,
                        language
                    )
                );
            }

            const savedAssignment = await res.json() as Assignment;
            const nextAssignments = editId
                ? localAssignments.map((assignment) =>
                    assignment.id === savedAssignment.id ? savedAssignment : assignment
                )
                : [...localAssignments, savedAssignment];

            setLocalAssignments(nextAssignments);

            toast({
                title: editId ? t("toastAssignmentSaveSuccessUpdate") : t("toastAssignmentSaveSuccessCreate"),
                description: editId ? t("toastAssignmentSaveDescUpdate") : t("toastAssignmentSaveDescCreate"),
            });

            resetForm();
            setShowForm(false);
            onAdded(nextAssignments);
        } catch (error) {
            toast({
                title: t("toastAssignmentSaveFailTitle"),
                description: resolveMutationFailureDescription(
                    error,
                    editId
                        ? "toastAssignmentSaveFailUpdateDesc"
                        : "toastAssignmentSaveFailCreateDesc"
                ),
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };

    const handleToggleVisible = async (id: string, visible: boolean) => {
        const previousAssignments = localAssignments;
        const nextAssignments = localAssignments.map((assignment) =>
            assignment.id === id ? { ...assignment, visible } : assignment
        );
        setVisibilityLoading(id);
        setLocalAssignments(nextAssignments);
        try {
            const res = await fetch(`/api/classrooms/${classId}/assignments/${id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ visible }),
            });
            if (!res.ok) {
                throw new Error(
                    await getLocalizedErrorMessageFromResponse(
                        res,
                        "toastAssignmentVisibleFailDesc",
                        t,
                        language
                    )
                );
            }
            toast({
                title: visible ? t("toastAssignmentVisibleShownTitle") : t("toastAssignmentVisibleHiddenTitle"),
                description: visible ? t("toastAssignmentVisibleShownDesc") : t("toastAssignmentVisibleHiddenDesc"),
            });
            onAdded(nextAssignments);
        } catch (error) {
            setLocalAssignments(previousAssignments);
            toast({
                title: t("toastAssignmentVisibleFailTitle"),
                description: resolveMutationFailureDescription(
                    error,
                    "toastAssignmentVisibleFailDesc"
                ),
                variant: "destructive",
            });
        } finally {
            setVisibilityLoading(null);
        }
    };

    const confirmDelete = async () => {
        if (!deleteId) return;
        setLoading(true);
        try {
            const res = await fetch(`/api/classrooms/${classId}/assignments/${deleteId}`, {
                method: "DELETE",
            });
            if (!res.ok) {
                throw new Error(
                    await getLocalizedErrorMessageFromResponse(
                        res,
                        "toastAssignmentDeleteFailDesc",
                        t,
                        language
                    )
                );
            }
            toast({
                title: t("toastAssignmentDeleteSuccessTitle"),
                description: t("toastAssignmentDeleteSuccessDesc"),
            });
            const nextAssignments = localAssignments.filter((assignment) => assignment.id !== deleteId);
            setLocalAssignments(nextAssignments);
            onAdded(nextAssignments);
            setDeleteId(null);
            if (editId === deleteId) resetForm();
        } catch (error) {
            toast({
                title: t("toastAssignmentDeleteFailTitle"),
                description: resolveMutationFailureDescription(
                    error,
                    "toastAssignmentDeleteFailDesc"
                ),
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };

    // Drag-to-reorder
    const sensors = useSensors(
        useSensor(PointerSensor),
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
        })
    );

    const handleDragEnd = async (event: DragEndEvent) => {
        const { active, over } = event;
        if (!over || active.id === over.id) return;

        const previousAssignments = localAssignments;
        const oldIndex = localAssignments.findIndex((a) => a.id === active.id);
        const newIndex = localAssignments.findIndex((a) => a.id === over.id);
        const reordered = arrayMove(localAssignments, oldIndex, newIndex);
        setLocalAssignments(reordered);

        try {
            const res = await fetch(`/api/classrooms/${classId}/assignments`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(reordered.map((a, i) => ({ id: a.id, order: i }))),
            });
            if (!res.ok) {
                throw new Error(
                    await getLocalizedErrorMessageFromResponse(
                        res,
                        "toastAssignmentReorderFailDesc",
                        t,
                        language
                    )
                );
            }
            onAdded(reordered.map((assignment, index) => ({ ...assignment, order: index })));
        } catch (error) {
            setLocalAssignments(previousAssignments);
            toast({
                title: t("toastAssignmentReorderFailTitle"),
                description: resolveMutationFailureDescription(
                    error,
                    "toastAssignmentReorderFailDesc"
                ),
                variant: "destructive",
            });
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                size="wide"
                className="flex h-[min(calc(100dvh-24px),56rem)] w-[calc(100vw-24px)] max-w-5xl flex-col overflow-hidden rounded-2xl border-2 border-slate-200/80 bg-white p-0 shadow-2xl md:rounded-3xl"
            >
                {/* Header */}
                <DialogHeader
                    className={`sticky top-0 z-20 flex shrink-0 flex-row items-center justify-between border-b border-white/10 px-4 py-3 text-white shadow-sm backdrop-blur-sm sm:px-8 sm:py-5 ${getThemeHorizontalBgClass(theme)}`}
                    style={getThemeBgStyle(theme)}
                >
                    <DialogTitle className="flex min-w-0 items-center gap-2 pr-10 text-lg font-black tracking-tight text-white drop-shadow-sm sm:gap-3 sm:text-2xl">
                        <div className="rounded-xl border border-white/30 bg-white/20 p-2 shadow-inner">
                            <Settings2 className="h-5 w-5 rotate-45 sm:h-6 sm:w-6" />
                        </div>
                        <span className="leading-snug break-words">
                            {t("assignmentDialogTitle")} (ASSIGNMENTS)
                        </span>
                    </DialogTitle>
                </DialogHeader>

                <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-slate-50">
                    {/* Left Column - Assignment List */}
                    {!showForm && <div className="min-h-0 flex-1 overflow-y-auto p-3 scrollbar-thin scrollbar-thumb-slate-300 sm:p-6">
                        <div className="flex h-full min-h-[10rem] flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-sm">
                            <div className="flex shrink-0 flex-col gap-2 border-b border-slate-100 bg-slate-50/90 p-4 sm:flex-row sm:items-center sm:justify-between">
                                <div className="flex items-center gap-2 font-bold text-slate-800">
                                    <span className="text-lg" aria-hidden>📄</span>{" "}
                                    {t("assignmentListHeading", { count: localAssignments.length })}
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="hidden text-xs font-semibold text-slate-600 sm:inline">{t("assignmentDragReorderHint")}</span>
                                    <Button type="button" variant="outline" onClick={() => setShowSetPanel((value) => !value)} className="min-h-11" aria-expanded={showSetPanel}>
                                        <BookOpen className="mr-2 h-4 w-4" />{language === "th" ? "ชุดภารกิจ" : "Assignment sets"}
                                    </Button>
                                    <Button type="button" onClick={() => { resetForm(); setShowForm(true); }} className="min-h-11">
                                        <Plus className="mr-2 h-4 w-4" />{t("assignmentFormCreateTitle")}
                                    </Button>
                                </div>
                            </div>

                            {showSetPanel && (
                                <div className="shrink-0 space-y-3 border-b border-slate-200 bg-white p-4">
                                    <p className="text-sm font-semibold text-slate-800">{language === "th" ? "บันทึกงานในห้องนี้เป็นชุด เพื่อนำไปใช้กับห้องอื่น" : "Save this classroom's assignments for other classrooms"}</p>
                                    <div className="flex flex-col gap-2 sm:flex-row">
                                        <Input value={assignmentSetName} onChange={(event) => setAssignmentSetName(event.target.value)} maxLength={80} placeholder={language === "th" ? "ชื่อชุดภารกิจ เช่น วิทยาศาสตร์ ม.1 บทที่ 1" : "Set name"} aria-label={language === "th" ? "ชื่อชุดภารกิจ" : "Set name"} />
                                        <Button type="button" variant="outline" onClick={saveAssignmentSet} disabled={setBusy || !assignmentSetName.trim() || !localAssignments.some((a) => ["score", "standard", "checklist", "homework"].includes(a.type))} className="min-h-11 shrink-0">
                                            <Save className="mr-2 h-4 w-4" />{language === "th" ? "บันทึกเป็นชุด" : "Save set"}
                                        </Button>
                                    </div>
                                    <p className="text-xs text-slate-600">{language === "th" ? "คัดลอกเฉพาะคะแนน เช็กลิสต์ และการบ้าน ไม่รวมคะแนนหรือคำตอบนักเรียน งานที่นำมาใช้จะซ่อนอยู่และไม่มีกำหนดส่ง" : "Copies score, checklist and homework only. Student data is excluded; copied work is hidden without a deadline."}</p>
                                    <div className="max-h-40 space-y-2 overflow-y-auto">
                                        {assignmentSets.length === 0 && <p className="text-sm text-slate-500">{language === "th" ? "ยังไม่มีชุดภารกิจที่บันทึกไว้" : "No saved sets yet"}</p>}
                                        {assignmentSets.map((set) => (
                                            <div key={set.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2">
                                                <span className="text-sm font-medium text-slate-800">{set.name} · {set.count} {language === "th" ? "งาน" : "assignments"}</span>
                                                <Button type="button" size="sm" variant="outline" disabled={setBusy} onClick={() => applyAssignmentSet(set.id)}>{language === "th" ? "นำมาใช้ในห้องนี้" : "Apply to this class"}</Button>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-[#f4f6fb] p-3 sm:p-4">
                                {localAssignments.length === 0 ? (
                                    <div className="flex h-full min-h-[8rem] items-center justify-center px-4 text-center text-base font-medium text-slate-600">
                                        {t("assignmentEmptyList")}
                                    </div>
                                ) : (
                                    <DndContext
                                        sensors={sensors}
                                        collisionDetection={closestCenter}
                                        onDragEnd={handleDragEnd}
                                    >
                                        <SortableContext
                                            items={localAssignments.map((a) => a.id)}
                                            strategy={verticalListSortingStrategy}
                                        >
                                            {localAssignments.map((a) => (
                                                <SortableItem
                                                    key={a.id}
                                                    a={a}
                                                    onEdit={startEdit}
                                                    onToggleVisible={handleToggleVisible}
                                                    onDelete={(id) => setDeleteId(id)}
                                                    visibilityLoading={visibilityLoading}
                                                    submissionCount={students.filter((student) => student.submissions.some((submission) => submission.assignmentId === a.id && Boolean(submission.content?.trim()))).length}
                                                    pendingCount={students.filter((student) => student.submissions.some((submission) => {
                                                        if (submission.assignmentId !== a.id || !submission.content?.trim()) return false;
                                                        const parsed = parseStudentTextSubmissionContent(submission.content);
                                                        return !parsed?.teacherReview;
                                                    })).length}
                                                />
                                            ))}
                                        </SortableContext>
                                    </DndContext>
                                )}
                            </div>
                        </div>
                    </div>}

                    {showForm && <div className="flex min-h-0 w-full flex-1 flex-col bg-white">
                        <form onSubmit={handleSubmit} className="flex flex-col h-full">
                            <div className="shrink-0 px-4 pt-4 sm:px-6">
                                <Button type="button" variant="ghost" className="mb-2" onClick={() => { resetForm(); setShowForm(false); }}>← {t("assignmentListHeading", { count: localAssignments.length })}</Button>
                                <div
                                    className={`flex items-center gap-3 rounded-t-xl p-4 text-lg font-bold text-white shadow-md ${getThemeHorizontalBgClass(theme)}`}
                                    style={getThemeBgStyle(theme)}
                                >
                                    {editId ? (
                                        <><Edit className="h-6 w-6 shrink-0 text-white/90" /> {t("assignmentFormEditTitle")}</>
                                    ) : (
                                        <><Plus className="h-6 w-6 shrink-0 stroke-[3] text-white/90" /> {t("assignmentFormCreateTitle")}</>
                                    )}
                                </div>
                            </div>

                            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-6">
                                {/* Type Selector */}
                                {isLegacyEdit ? (
                                    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                                        <div className="flex items-start gap-3">
                                            <BookOpen className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                                            <div>
                                                <p className="font-black text-amber-900">{t("assignmentLegacyEditTitle")}</p>
                                                <p className="mt-1 text-sm text-amber-800">{t("assignmentLegacyEditDesc")}</p>
                                                <p className="mt-2 text-xs font-bold text-amber-700">
                                                    {assignmentFormTypeLabel(t, type)}
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                ) : <RadioGroup
                                    key={editId ?? "new-assignment"}
                                    value={type}
                                    onValueChange={(v) => {
                                        const next = v as AssignmentFormType;
                                        setType(next);
                                        if (next !== "quiz") setQuizSetId("");
                                    }}
                                    className="grid grid-cols-3 gap-2"
                                >
                                    <Label
                                        htmlFor="scoreType"
                                        className={`flex min-h-[88px] flex-col items-center justify-center rounded-xl border-2 p-2 cursor-pointer transition-all ${
                                            type === "score"
                                                ? "border-[#3b82f6] bg-blue-50 text-[#3b82f6]"
                                                : "border-slate-100 bg-white text-slate-400 hover:border-blue-200"
                                        }`}
                                    >
                                        <RadioGroupItem value="score" id="scoreType" className="sr-only" />
                                        <Star className={`w-8 h-8 mb-2 ${type === "score" ? "fill-[#3b82f6] text-[#3b82f6]" : ""}`} />
                                        <span className="font-bold text-xs">{t("assignmentFormTypeScore")}</span>
                                    </Label>
                                    <Label
                                        htmlFor="checklistType"
                                        className={`flex min-h-[88px] flex-col items-center justify-center rounded-xl border-2 p-2 cursor-pointer transition-all ${
                                            type === "checklist"
                                                ? "border-[#10b981] bg-emerald-50 text-[#10b981]"
                                                : "border-slate-100 bg-white text-slate-400 hover:border-emerald-200"
                                        }`}
                                    >
                                        <RadioGroupItem value="checklist" id="checklistType" className="sr-only" />
                                        <CheckSquare className="w-8 h-8 mb-2" />
                                        <span className="font-bold text-xs">{t("assignmentFormTypeChecklist")}</span>
                                    </Label>
                                    <Label htmlFor="homeworkType" className={`flex min-h-[88px] flex-col items-center justify-center rounded-xl border-2 p-2 cursor-pointer transition-all ${type === "homework" || type === "quiz" || type === "worksheet" ? "border-violet-500 bg-violet-50 text-violet-700" : "border-slate-100 bg-white text-slate-400 hover:border-violet-200"}`}>
                                        <RadioGroupItem value="homework" id="homeworkType" className="sr-only" />
                                        <BookOpen className="mb-2 h-8 w-8" />
                                        <span className="text-xs font-bold">{t("assignmentFormTypeHomework")}</span>
                                    </Label>
                                </RadioGroup>}
                                {type === "homework" && <p className="text-sm text-violet-700">{t("assignmentHomeworkTextFormat")}</p>}

                                <div className="space-y-2">
                                    <Label className="text-slate-700 font-bold text-sm">{t("assignmentNameLabel")}</Label>
                                    <Input
                                        placeholder={t("assignmentNamePlaceholder")}
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                        className="h-12 border-slate-200 text-base font-medium shadow-sm focus-visible:ring-2 focus-visible:ring-slate-400"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <Label className="text-slate-700 font-bold text-sm">{t("assignmentDescriptionLabel")}</Label>
                                    <Textarea
                                        placeholder={t("assignmentDescriptionPlaceholder")}
                                        value={description}
                                        onChange={(e) => setDescription(e.target.value)}
                                        rows={3}
                                        className="min-h-[4.5rem] resize-y border-slate-200 text-base focus-visible:ring-2 focus-visible:ring-slate-400"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <Label className="text-slate-700 font-bold text-sm">{t("assignmentDeadlineLabel")}</Label>
                                    <Input
                                        type="datetime-local"
                                        value={deadlineLocal}
                                        onChange={(e) => setDeadlineLocal(e.target.value)}
                                        className="h-12 border-slate-200 font-medium focus-visible:ring-2 focus-visible:ring-slate-400"
                                    />
                                    <p className="text-[11px] text-slate-500">{t("assignmentDeadlineHint")}</p>
                                </div>

                                {(type === "score" || type === "homework") && (
                                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 animate-in fade-in slide-in-from-bottom-2">
                                        <div className="space-y-2">
                                            <Label className="text-slate-600 font-bold text-xs uppercase tracking-wider">{t("assignmentMaxScoreLabel")}</Label>
                                            <Input
                                                type="number"
                                                min="1"
                                                value={maxScore}
                                                onChange={(e) => setMaxScore(parseInt(e.target.value) || 0)}
                                                className="h-12 border-slate-200 text-center text-xl font-bold shadow-sm focus-visible:ring-2 focus-visible:ring-slate-400"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label className="text-slate-600 font-bold text-xs uppercase tracking-wider">{t("assignmentPassScoreLabel")}</Label>
                                            <Input
                                                type="number"
                                                min="0"
                                                placeholder="-"
                                                value={passScore}
                                                onChange={(e) => setPassScore(e.target.value)}
                                                className="h-12 text-xl font-bold text-center border-emerald-200 focus-visible:ring-emerald-500 shadow-sm text-emerald-600 placeholder:text-emerald-200 bg-emerald-50/30"
                                            />
                                        </div>
                                    </div>
                                )}

                                {type === "homework" && (
                                    <section className="space-y-3 rounded-xl border border-violet-200 bg-violet-50/50 p-4" aria-label="เกณฑ์ให้ AI ตรวจการบ้าน">
                                        <div className="rounded-lg border border-violet-200 bg-white p-3">
                                            <Button type="button" variant="outline" onClick={() => setShowAiSettings((value) => !value)} aria-expanded={showAiSettings}>ตั้งค่าความเห็น AI</Button>
                                            {showAiSettings && <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                                                <label className="flex items-center gap-2"><input type="checkbox" checked={!aiSettings.showFeedbackToStudent} onChange={(event) => setAiSettings((value) => ({ ...value, showFeedbackToStudent: !event.target.checked }))} />ซ่อนความเห็น AI จากนักเรียน</label>
                                                <label className="flex items-center gap-2"><input type="checkbox" checked={aiSettings.allowDecimal} onChange={(event) => setAiSettings((value) => ({ ...value, allowDecimal: event.target.checked }))} />คะแนน AI มีทศนิยมได้</label>
                                                <label className="space-y-1">ภาษาของข้อเสนอแนะ<select className="block h-10 w-full rounded-md border border-slate-200 bg-white px-2" value={aiSettings.language} onChange={(event) => setAiSettings((value) => ({ ...value, language: event.target.value as "th" | "en" }))}><option value="th">ภาษาไทย</option><option value="en">ภาษาอังกฤษ</option></select></label>
                                                <label className="space-y-1">คำลงท้ายภาษาไทย<select className="block h-10 w-full rounded-md border border-slate-200 bg-white px-2" value={aiSettings.thaiEnding} onChange={(event) => setAiSettings((value) => ({ ...value, thaiEnding: event.target.value as "neutral" | "khrap" | "kha" }))}><option value="neutral">ไม่กำหนด</option><option value="khrap">ครับ</option><option value="kha">ค่ะ / คะ</option></select></label>
                                                <p className="text-xs text-slate-600 sm:col-span-2">นักเรียนจะเห็นความเห็น AI หลังครูยืนยันคะแนนเท่านั้น และครูยังแก้ข้อความก่อนบันทึกได้</p>
                                            </div>}
                                        </div>
                                        <div className="space-y-2 rounded-lg border border-violet-200 bg-white p-3">
                                            <h3 className="text-sm font-bold text-violet-950">ให้ AI ช่วยร่างเกณฑ์ตามช่วงคะแนน</h3>
                                            <p className="text-xs text-slate-600">ชื่องานใช้จากช่องด้านบน ระบุลักษณะงานและวิธีให้คะแนน แล้วปรับช่วงในตารางก่อนให้ AI ร่าง</p>
                                            <Label htmlFor="rubric-instructions">งานนี้คืออะไร และให้คะแนนอย่างไร</Label>
                                            <Textarea id="rubric-instructions" maxLength={1000} rows={3} placeholder="เช่น เขียนเรียงความเรื่องสิ่งแวดล้อม ให้คะแนนความตรงประเด็น การเรียบเรียง และการใช้ภาษา" value={rubricInstructions} onChange={(event) => setRubricInstructions(event.target.value)} />
                                            <div className="overflow-x-auto rounded-lg border border-slate-200">
                                                <table className="w-full min-w-[500px] border-collapse text-left text-sm">
                                                    <thead className="bg-slate-50 text-slate-700"><tr><th scope="col" className="w-28 px-3 py-2">คะแนนเริ่ม</th><th scope="col" className="w-28 px-3 py-2">คะแนนสิ้นสุด</th><th scope="col" className="px-3 py-2">ลักษณะงานที่ได้คะแนนช่วงนี้</th><th scope="col" className="w-12 px-2 py-2">ลบ</th></tr></thead>
                                                    <tbody>{scoreBands.map((band, index) => <tr key={index} className="border-t border-slate-200 align-top">
                                                        <td className="p-2"><Input aria-label={`คะแนนเริ่มช่วง ${index + 1}`} type="number" min={0} max={maxScore} step={1} value={band.min} onChange={(event) => setScoreBands((items) => items.map((item, i) => i === index ? { ...item, min: Number(event.target.value) } : item))} /></td>
                                                        <td className="p-2"><Input aria-label={`คะแนนสิ้นสุดช่วง ${index + 1}`} type="number" min={0} max={maxScore} step={1} value={band.max} onChange={(event) => setScoreBands((items) => items.map((item, i) => i === index ? { ...item, max: Number(event.target.value) } : item))} /></td>
                                                        <td className="p-2"><Textarea aria-label={`ลักษณะงานช่วง ${index + 1}`} rows={2} maxLength={120} placeholder="ให้ AI ช่วยร่าง หรือครูเขียนเอง" value={band.description} onChange={(event) => setScoreBands((items) => items.map((item, i) => i === index ? { ...item, description: event.target.value } : item))} /></td>
                                                        <td className="p-2"><Button type="button" size="icon" variant="ghost" aria-label={`ลบช่วง ${index + 1}`} disabled={scoreBands.length <= 2} onClick={() => setScoreBands((items) => items.filter((_, i) => i !== index))}><Trash2 className="h-4 w-4" /></Button></td>
                                                    </tr>)}</tbody>
                                                </table>
                                            </div>
                                            <div className="flex flex-wrap gap-2">
                                                <Button type="button" size="sm" variant="outline" disabled={scoreBands.length >= 8} onClick={() => setScoreBands((items) => [...items, { min: 0, max: 0, description: "" }])}>เพิ่มช่วง</Button>
                                                <Button type="button" size="sm" variant="outline" onClick={() => setScoreBands(defaultScoreBands(maxScore))}>แบ่งช่วงอัตโนมัติ</Button>
                                                <Button type="button" size="sm" disabled={generatingRubric} onClick={() => void generateScoreBandDescriptions()}>{generatingRubric ? "AI กำลังร่าง..." : "ให้ AI ร่างลักษณะงาน"}</Button>
                                                <Button type="button" size="sm" variant="secondary" disabled={!scoreBandsValid || orderedBands.some((band) => !band.description.trim()) || orderedBands.map((band) => `${band.min === band.max ? band.min : `${band.min}-${band.max}`} คะแนน: ${band.description.trim()}`).join("\n").length > 500} onClick={() => {
                                                    const text = orderedBands.map((band) => `${band.min === band.max ? band.min : `${band.min}-${band.max}`} คะแนน: ${band.description.trim()}`).join("\n");
                                                    setGradingRubric([{ title: "ภาพรวมของงาน", description: text, points: maxScore }]);
                                                }}>ใช้ตารางนี้เป็น Rubric</Button>
                                            </div>
                                        </div>
                                        <div className="flex flex-wrap items-start justify-between gap-2">
                                            <div>
                                                <h3 className="text-sm font-bold text-violet-950">เกณฑ์ให้ AI ตรวจการบ้าน (Rubric)</h3>
                                                <p className="text-xs text-violet-700">กำหนดสิ่งที่ต้องตรวจและคะแนนแต่ละข้อ AI จะเสนอคะแนนตามเกณฑ์นี้ให้ครูยืนยัน</p>
                                            </div>
                                            <Button type="button" variant="outline" size="sm" disabled={gradingRubric.length >= 20} onClick={() => setGradingRubric((items) => [...items, { title: "", description: "", points: 1 }])}>
                                                <Plus className="mr-1 h-4 w-4" /> เพิ่มเกณฑ์
                                            </Button>
                                        </div>
                                        {gradingRubric.map((item, index) => (
                                            <div key={index} className="space-y-2 rounded-lg border border-violet-100 bg-white p-3">
                                                <div className="flex items-center gap-2">
                                                    <Input aria-label={`ชื่อเกณฑ์ข้อ ${index + 1}`} maxLength={120} placeholder={`เกณฑ์ข้อ ${index + 1} เช่น เนื้อหาถูกต้อง`} value={item.title} onChange={(e) => setGradingRubric((items) => items.map((entry, i) => i === index ? { ...entry, title: e.target.value } : entry))} />
                                                    <Input aria-label={`คะแนนเกณฑ์ข้อ ${index + 1}`} type="number" min={1} step={1} className="w-20 shrink-0" value={item.points} onChange={(e) => setGradingRubric((items) => items.map((entry, i) => i === index ? { ...entry, points: Number(e.target.value) } : entry))} />
                                                    <Button type="button" variant="ghost" size="icon" aria-label={`ลบเกณฑ์ข้อ ${index + 1}`} onClick={() => setGradingRubric((items) => items.filter((_, i) => i !== index))}><Trash2 className="h-4 w-4" /></Button>
                                                </div>
                                                <Textarea aria-label={`คำอธิบายเกณฑ์ข้อ ${index + 1}`} maxLength={500} rows={2} placeholder="อธิบายว่าคำตอบแบบใดได้คะแนน" value={item.description} onChange={(e) => setGradingRubric((items) => items.map((entry, i) => i === index ? { ...entry, description: e.target.value } : entry))} />
                                            </div>
                                        ))}
                                        <p className={cn("text-xs font-semibold", gradingRubric.length && gradingRubric.reduce((sum, item) => sum + item.points, 0) !== maxScore ? "text-red-700" : "text-violet-700")}>คะแนนเกณฑ์รวม {gradingRubric.reduce((sum, item) => sum + item.points, 0)} / {maxScore} คะแนนเต็ม</p>
                                    </section>
                                )}

                                {type === "checklist" && (
                                    <div className="space-y-3 animate-in fade-in slide-in-from-bottom-2 bg-slate-50 p-4 rounded-xl border border-slate-200">
                                        <Label className="text-slate-700 font-bold text-sm">
                                            {t("assignmentChecklistTitle", { count: checklists.length })}
                                        </Label>
                                        <div className="space-y-2 max-h-[200px] overflow-y-auto pr-2">
                                            {checklists.map((item, index) => (
                                                <div key={index} className="flex gap-2 items-center">
                                                    <div className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center shrink-0 text-slate-500 font-bold text-xs">
                                                        {index + 1}
                                                    </div>
                                                    <Input
                                                        placeholder={t("assignmentChecklistItemPlaceholder")}
                                                        value={item.text}
                                                        onChange={(e) => handleChecklistChange(index, 'text', e.target.value)}
                                                        className="flex-1 h-10 focus-visible:ring-emerald-500 border-slate-200"
                                                    />
                                                    <div className="flex items-center gap-1 shrink-0">
                                                        <Input
                                                            type="number"
                                                            min="0"
                                                            placeholder={t("assignmentChecklistPointsPlaceholder")}
                                                            value={item.points}
                                                            onChange={(e) => handleChecklistChange(index, 'points', parseInt(e.target.value) || 0)}
                                                            className="w-16 h-10 text-center font-bold text-emerald-600 border-emerald-100 bg-emerald-50/30"
                                                        />
                                                        <span className="text-[10px] text-slate-400 font-bold hidden sm:inline">
                                                            {t("assignmentChecklistPointsUnit")}
                                                        </span>
                                                    </div>
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="icon"
                                                        onClick={() => handleRemoveChecklist(index)}
                                                        className="text-slate-300 hover:text-red-500 h-9 w-9 shrink-0"
                                                        disabled={checklists.length === 1}
                                                    >
                                                        <X className="w-4 h-4" />
                                                    </Button>
                                                </div>
                                            ))}
                                        </div>
                                        <div className="pt-2 border-t mt-2 flex justify-between items-center text-xs">
                                            <span className="text-slate-500 font-medium">{t("assignmentChecklistTotalLabel")}</span>
                                            <span className="font-black text-emerald-600 text-lg">
                                                {checklists.reduce((sum, item) => sum + (item.points || 0), 0)}
                                            </span>
                                        </div>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            onClick={handleAddChecklist}
                                            className="w-full h-10 border-dashed border-2 border-slate-200 text-slate-500 hover:text-emerald-600 hover:border-emerald-300 hover:bg-emerald-50 font-bold bg-white"
                                        >
                                            <Plus className="w-4 h-4 mr-2" /> {t("assignmentChecklistAddRow")}
                                        </Button>
                                    </div>
                                )}

                                {type === "quiz" && (
                                    <div className="space-y-3 animate-in fade-in slide-in-from-bottom-2 rounded-xl border border-yellow-200 bg-yellow-50/90 p-4">
                                        <Label className="text-sm font-bold text-yellow-900">{t("assignmentQuestionSetLabel")}</Label>
                                        <Select
                                            value={quizSetId || QUIZ_SET_NONE}
                                            onValueChange={(v) =>
                                                setQuizSetId(v === QUIZ_SET_NONE ? "" : v)
                                            }
                                        >
                                            <SelectTrigger className="h-12 w-full max-w-full border-yellow-200 bg-white text-left font-medium shadow-sm">
                                                <SelectValue placeholder={t("assignmentSelectSetPlaceholder")} />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value={QUIZ_SET_NONE}>{t("assignmentSelectSetNone")}</SelectItem>
                                                {questionSets.map((s) => (
                                                    <SelectItem key={s.id} value={s.id}>
                                                        {t("assignmentSetOptionLabel", {
                                                            title: s.title,
                                                            count: questionCount(s.questions),
                                                        })}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                        {questionSets.length === 0 ? (
                                            <p className="text-xs font-medium text-amber-800">{t("assignmentNoSetsHint")}</p>
                                        ) : (
                                            <p className="text-xs text-yellow-900/80">{t("assignmentQuizMaxHint")}</p>
                                        )}
                                        <div className="space-y-2 pt-2 border-t border-yellow-200/80">
                                            <Label className="text-sm font-bold text-yellow-900">
                                                {t("assignmentQuizReviewPolicyLabel")}
                                            </Label>
                                            <Select
                                                value={quizReviewPolicy}
                                                onValueChange={setQuizReviewPolicy}
                                            >
                                                <SelectTrigger className="h-11 w-full border-yellow-200 bg-white text-left text-sm font-medium">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value={QUIZ_REVIEW_INHERIT}>
                                                        {t("quizReviewModeInherit")}
                                                    </SelectItem>
                                                    <SelectItem value="end_only">{t("quizReviewModeEndOnly")}</SelectItem>
                                                    <SelectItem value="never">{t("quizReviewModeScoreOnly")}</SelectItem>
                                                </SelectContent>
                                            </Select>
                                            <p className="text-[11px] text-yellow-900/75 leading-snug">
                                                {t("assignmentQuizReviewPerQuestionNote")}
                                            </p>
                                        </div>
                                        <div className="space-y-2 pt-2 border-t border-yellow-200/80">
                                            <Label className="text-sm font-bold text-yellow-900">
                                                {t("assignmentQuizTimeLimitLabel")}
                                            </Label>
                                            <Input
                                                type="number"
                                                min={1}
                                                max={1440}
                                                value={quizTimeLimitMinutes}
                                                onChange={(e) => setQuizTimeLimitMinutes(e.target.value)}
                                                placeholder={t("assignmentQuizTimeLimitUnlimited")}
                                                className="h-11 border-yellow-200 bg-white"
                                            />
                                            <p className="text-[11px] text-yellow-900/75 leading-snug">
                                                {t("assignmentQuizTimeLimitHint")}
                                            </p>
                                        </div>
                                    </div>
                                )}

                                {type === "worksheet" && (
                                    <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2">
                                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                            <div className="space-y-2">
                                                <Label className="text-slate-600 font-bold text-xs uppercase tracking-wider">
                                                    {t("assignmentMaxScoreLabel")}
                                                </Label>
                                                <Input
                                                    type="number"
                                                    value={sumWorksheetMaxScore(worksheetData)}
                                                    readOnly
                                                    className="h-12 border-fuchsia-200 bg-fuchsia-50 text-center text-xl font-bold text-fuchsia-700"
                                                />
                                            </div>
                                            <div className="space-y-2">
                                                <Label className="text-slate-600 font-bold text-xs uppercase tracking-wider">
                                                    {t("assignmentPassScoreLabel")}
                                                </Label>
                                                <Input
                                                    type="number"
                                                    min="0"
                                                    placeholder="-"
                                                    value={passScore}
                                                    onChange={(e) => setPassScore(e.target.value)}
                                                    className="h-12 border-fuchsia-200 bg-white text-center text-xl font-bold text-fuchsia-700"
                                                />
                                            </div>
                                        </div>
                                        <WorksheetMediaPickerPanel
                                            selectedId={worksheetMediaId}
                                            selectedWorksheet={
                                                validateWorksheetData(worksheetData).ok ? worksheetData : null
                                            }
                                            onSelect={(item) => {
                                                setWorksheetMediaId(item.id);
                                                setWorksheetData(item.worksheetData);
                                                setMediaReferences((current) => [
                                                    ...current.filter((reference) => reference.type !== "worksheet"),
                                                    createTeachingMediaReference(item),
                                                ]);
                                                if (!name.trim()) setName(item.title);
                                                if (!description.trim() && item.description) {
                                                    setDescription(item.description);
                                                }
                                            }}
                                            disabled={loading}
                                        />
                                    </div>
                                )}
                            </div>

                            {/* Footer */}
                            <div className="p-6 bg-slate-50 border-t border-slate-200 mt-auto shrink-0 space-y-3">
                                <Button
                                    type="submit"
                                    disabled={loading}
                                    size="lg"
                                    className={cn(
                                        "h-14 w-full rounded-xl border-0 text-lg font-bold text-white shadow-lg transition-all hover:-translate-y-0.5 hover:opacity-90",
                                        getThemeHorizontalBgClass(theme)
                                    )}
                                    style={getThemeBgStyle(theme)}
                                >
                                    {editId ? (
                                        <><Save className="w-5 h-5 mr-2" />{t("assignmentSubmitSaveEdit")}</>
                                    ) : (
                                        <><Plus className="w-5 h-5 mr-2" />{t("assignmentSubmitSaveCreate")}</>
                                    )}
                                </Button>
                                {editId && (
                                    <Button
                                        type="button"
                                        onClick={() => { resetForm(); setShowForm(false); }}
                                        variant="outline"
                                        className="w-full h-11 font-bold rounded-xl border-2 border-slate-200 hover:border-red-200 hover:text-red-600 hover:bg-red-50"
                                    >
                                        <XCircle className="w-4 h-4 mr-2" /> {t("assignmentCancelEdit")}
                                    </Button>
                                )}
                            </div>
                        </form>
                    </div>}
                </div>
            </DialogContent>

            <AlertDialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
                <AlertDialogContent size="wide">
                    <div className="mx-auto w-full max-w-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle>{t("assignmentDeleteConfirmTitle")}</AlertDialogTitle>
                        <AlertDialogDescription>{t("assignmentDeleteConfirmDesc")}</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={loading}>{t("cancel")}</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={(e) => { e.preventDefault(); confirmDelete(); }}
                            disabled={loading}
                            className="bg-red-600 hover:bg-red-700"
                        >
                            {t("assignmentDeleteAction")}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                    </div>
                </AlertDialogContent>
            </AlertDialog>
        </Dialog>
    );
}
