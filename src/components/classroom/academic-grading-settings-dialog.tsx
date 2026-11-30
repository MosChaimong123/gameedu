"use client";

import { useEffect, useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown, Plus, Save, Settings2, Trash2 } from "lucide-react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useLanguage } from "@/components/providers/language-provider";
import { useToast } from "@/components/ui/use-toast";
import {
  classroomAcademicConfigSchema,
  type ClassroomAcademicConfig,
} from "@/lib/services/classroom-settings/academic-config";
import { GoogleSheetsConnectionPanel } from "@/components/classroom/google-sheets-connection-panel";

interface AcademicGradingSettingsDialogProps {
  classId: string;
  config: ClassroomAcademicConfig;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (config: ClassroomAcademicConfig) => void;
  assignments: { id: string; name: string }[];
  googleSheetsEnabled?: boolean;
}

function newId(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`;
}

export function AcademicGradingSettingsDialog({
  classId,
  config,
  open,
  onOpenChange,
  onSaved,
  assignments,
  googleSheetsEnabled = false,
}: AcademicGradingSettingsDialogProps) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const form = useForm<ClassroomAcademicConfig>({
    resolver: zodResolver(classroomAcademicConfigSchema),
    mode: "onChange",
    defaultValues: structuredClone(config),
  });
  const terms = useFieldArray({ control: form.control, name: "terms" });
  const categories = useFieldArray({ control: form.control, name: "categories" });
  const gradeBands = useFieldArray({ control: form.control, name: "gradeBands" });
  const watchedCategories = form.watch("categories");
  const watchedTerms = form.watch("terms");
  const watchedMappings = form.watch("assignmentMappings");
  const calculationStatus = form.watch("calculationStatus");
  const categoryWeightTotal = useMemo(
    () => watchedCategories.reduce((sum, category) => sum + (Number(category.weight) || 0), 0),
    [watchedCategories]
  );

  useEffect(() => {
    if (open) form.reset(structuredClone(config));
  }, [config, form, open]);

  const removeTerm = (index: number) => {
    const current = form.getValues();
    if (current.terms.length <= 1) return;
    const removedId = current.terms[index]?.id;
    const nextTerms = current.terms.filter((_, termIndex) => termIndex !== index);
    terms.remove(index);
    form.setValue(
      "assignmentMappings",
      Object.fromEntries(
        Object.entries(current.assignmentMappings).filter(([, mapping]) => mapping.termId !== removedId)
      ),
      { shouldValidate: true, shouldDirty: true }
    );
    if (removedId === current.activeTermId) {
      form.setValue("activeTermId", nextTerms[0].id, { shouldValidate: true, shouldDirty: true });
    }
  };

  const removeCategory = (index: number) => {
    const current = form.getValues();
    if (current.categories.length <= 1) return;
    const removedId = current.categories[index]?.id;
    categories.remove(index);
    form.setValue(
      "assignmentMappings",
      Object.fromEntries(
        Object.entries(current.assignmentMappings).filter(([, mapping]) => mapping.categoryId !== removedId)
      ),
      { shouldValidate: true, shouldDirty: true }
    );
  };

  const setAssignmentMapping = (
    assignmentId: string,
    next: { termId?: string; categoryId?: string; remove?: boolean }
  ) => {
    const current = form.getValues("assignmentMappings");
    if (next.remove) {
      const updated = { ...current };
      delete updated[assignmentId];
      form.setValue("assignmentMappings", updated, { shouldValidate: true, shouldDirty: true });
      return;
    }
    form.setValue(
      "assignmentMappings",
      {
        ...current,
        [assignmentId]: {
          termId: next.termId ?? current[assignmentId]?.termId ?? form.getValues("activeTermId"),
          categoryId: next.categoryId ?? current[assignmentId]?.categoryId ?? form.getValues("categories.0.id"),
        },
      },
      { shouldValidate: true, shouldDirty: true }
    );
  };

  const submit = form.handleSubmit(async (values) => {
    try {
      const payload = {
        ...values,
        gradeBands: [...values.gradeBands].sort((a, b) => b.minPercent - a.minPercent),
      };
      const response = await fetch(`/api/classrooms/${classId}/academic-config`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error("save_failed");
      const saved = (await response.json()) as ClassroomAcademicConfig;
      form.reset(saved);
      onSaved(saved);
      onOpenChange(false);
      toast({
        title: t("academicConfigSavedTitle"),
        description: t("academicConfigSavedDescription"),
      });
    } catch {
      toast({
        title: t("academicConfigSaveFailedTitle"),
        description: t("academicConfigSaveFailedDescription"),
        variant: "destructive",
      });
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92vh] w-[96vw] max-w-6xl flex-col gap-0 overflow-hidden p-0 sm:!max-w-6xl">
        <DialogHeader className="border-b border-slate-200 bg-slate-50 px-6 py-5">
          <DialogTitle className="flex items-center gap-2 text-xl font-black text-slate-900">
            <Settings2 className="h-5 w-5 text-indigo-600" />
            {t("academicConfigTitle")}
          </DialogTitle>
          <DialogDescription>{t("academicConfigDescription")}</DialogDescription>
        </DialogHeader>

        <form id="academic-config-form" onSubmit={submit} className="flex-1 space-y-6 overflow-y-auto bg-slate-100 p-4 sm:p-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="academic-year">{t("academicConfigYearLabel")}</Label>
                <Input id="academic-year" {...form.register("academicYear")} placeholder={t("academicConfigYearPlaceholder")} />
              </div>
              <div className="space-y-2">
                <Label>{t("academicConfigActiveTermLabel")}</Label>
                <Controller
                  control={form.control}
                  name="activeTermId"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {watchedTerms.map((term) => (
                          <SelectItem key={term.id} value={term.id}>{term.name || t("academicConfigUnnamedTerm")}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            </div>
          </section>

          {googleSheetsEnabled ? (
            <GoogleSheetsConnectionPanel
              classId={classId}
              active={open}
              hasUnsavedChanges={form.formState.isDirty}
            />
          ) : null}

          <details className="group rounded-2xl border border-slate-200 bg-white">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 sm:p-5">
              <div>
                <h3 className="font-black text-slate-900">{t("academicConfigAdvancedTitle")}</h3>
                <p className="text-xs text-slate-500">{t("academicConfigAdvancedDescription")}</p>
              </div>
              <ChevronDown className="h-5 w-5 shrink-0 text-slate-500 transition-transform group-open:rotate-180" />
            </summary>
            <div className="space-y-6 border-t border-slate-200 bg-slate-50/70 p-4 sm:p-5">

          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-black text-slate-900">{t("academicConfigTermsTitle")}</h3>
                <p className="text-xs text-slate-500">{t("academicConfigTermsDescription")}</p>
              </div>
              <Button type="button" size="sm" variant="outline" onClick={() => terms.append({ id: newId("term"), name: "" })} disabled={terms.fields.length >= 6}>
                <Plus className="mr-2 h-4 w-4" />{t("academicConfigAddTerm")}
              </Button>
            </div>
            <div className="mt-4 space-y-2">
              {terms.fields.map((term, index) => (
                <div key={term.id} className="flex items-center gap-2">
                  <Input {...form.register(`terms.${index}.name`)} aria-label={t("academicConfigTermNameLabel", { count: index + 1 })} />
                  <Button type="button" variant="ghost" size="icon" className="shrink-0 text-rose-600" onClick={() => removeTerm(index)} disabled={terms.fields.length <= 1} aria-label={t("academicConfigRemoveTerm")}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-black text-slate-900">{t("academicConfigCategoriesTitle")}</h3>
                <p className="text-xs text-slate-500">{t("academicConfigCategoriesDescription")}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className={categoryWeightTotal === 100 ? "text-xs font-black text-emerald-700" : "text-xs font-black text-rose-600"}>
                  {t("academicConfigWeightTotal", { total: categoryWeightTotal })}
                </span>
                <Button type="button" size="sm" variant="outline" onClick={() => categories.append({ id: newId("category"), name: "", weight: 0 })} disabled={categories.fields.length >= 12}>
                  <Plus className="mr-2 h-4 w-4" />{t("academicConfigAddCategory")}
                </Button>
              </div>
            </div>
            <div className="mt-4 space-y-2">
              {categories.fields.map((category, index) => (
                <div key={category.id} className="grid grid-cols-[minmax(0,1fr)_90px_40px] items-center gap-2">
                  <Input {...form.register(`categories.${index}.name`)} aria-label={t("academicConfigCategoryNameLabel", { count: index + 1 })} />
                  <Input type="number" min={0} max={100} {...form.register(`categories.${index}.weight`, { valueAsNumber: true })} aria-label={t("academicConfigCategoryWeightLabel")} />
                  <Button type="button" variant="ghost" size="icon" className="text-rose-600" onClick={() => removeCategory(index)} disabled={categories.fields.length <= 1} aria-label={t("academicConfigRemoveCategory")}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <div>
              <h3 className="font-black text-slate-900">{t("academicConfigAssignmentMappingTitle")}</h3>
              <p className="text-xs text-slate-500">{t("academicConfigAssignmentMappingDescription")}</p>
            </div>
            <div className="mt-4 space-y-2">
              {assignments.length === 0 ? (
                <p className="rounded-xl bg-slate-50 px-3 py-4 text-center text-sm text-slate-500">
                  {t("academicConfigNoAssignments")}
                </p>
              ) : assignments.map((assignment) => {
                const mapping = watchedMappings[assignment.id];
                return (
                  <div key={assignment.id} className="grid gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[minmax(0,1fr)_170px_170px] sm:items-center">
                    <p className="truncate text-sm font-bold text-slate-800">{assignment.name}</p>
                    <Select
                      value={mapping?.termId ?? "unmapped"}
                      onValueChange={(value) => value === "unmapped"
                        ? setAssignmentMapping(assignment.id, { remove: true })
                        : setAssignmentMapping(assignment.id, { termId: value })}
                    >
                      <SelectTrigger aria-label={t("academicConfigAssignmentTermLabel")}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="unmapped">{t("academicConfigUnmapped")}</SelectItem>
                        {watchedTerms.map((term) => <SelectItem key={term.id} value={term.id}>{term.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <Select
                      value={mapping?.categoryId ?? "unmapped"}
                      onValueChange={(value) => value === "unmapped"
                        ? setAssignmentMapping(assignment.id, { remove: true })
                        : setAssignmentMapping(assignment.id, { categoryId: value })}
                    >
                      <SelectTrigger aria-label={t("academicConfigAssignmentCategoryLabel")}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="unmapped">{t("academicConfigUnmapped")}</SelectItem>
                        {watchedCategories.map((category) => <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>{t("academicConfigMissingPolicyLabel")}</Label>
                <Controller
                  control={form.control}
                  name="missingScorePolicy"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="exclude">{t("academicConfigMissingPolicyExclude")}</SelectItem>
                        <SelectItem value="zero">{t("academicConfigMissingPolicyZero")}</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
                <p className="text-xs text-slate-500">{t("academicConfigMissingPolicyHint")}</p>
              </div>
              <div className="space-y-2">
                <Label>{t("academicConfigStatusLabel")}</Label>
                <Controller
                  control={form.control}
                  name="calculationStatus"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="draft">{t("academicConfigStatusDraft")}</SelectItem>
                        <SelectItem value="active">{t("academicConfigStatusActive")}</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
                <p className={calculationStatus === "active" ? "text-xs font-bold text-amber-700" : "text-xs text-slate-500"}>
                  {calculationStatus === "active" ? t("academicConfigActivationWarning") : t("academicConfigDraftHint")}
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-black text-slate-900">{t("academicConfigGradeBandsTitle")}</h3>
                <p className="text-xs text-slate-500">{t("academicConfigGradeBandsDescription")}</p>
              </div>
              <Button type="button" size="sm" variant="outline" onClick={() => gradeBands.append({ label: "", minPercent: 0 })} disabled={gradeBands.fields.length >= 16}>
                <Plus className="mr-2 h-4 w-4" />{t("academicConfigAddGradeBand")}
              </Button>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {gradeBands.fields.map((band, index) => (
                <div key={band.id} className="grid grid-cols-[minmax(0,1fr)_100px_40px] items-center gap-2 rounded-xl bg-slate-50 p-2">
                  <Input {...form.register(`gradeBands.${index}.label`)} aria-label={t("academicConfigGradeLabel", { count: index + 1 })} />
                  <Input type="number" min={0} max={100} step="0.1" {...form.register(`gradeBands.${index}.minPercent`, { valueAsNumber: true })} aria-label={t("academicConfigMinimumPercentLabel")} />
                  <Button type="button" variant="ghost" size="icon" className="text-rose-600" onClick={() => gradeBands.remove(index)} disabled={gradeBands.fields.length <= 1} aria-label={t("academicConfigRemoveGradeBand")}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          </section>
            </div>
          </details>
        </form>

        <DialogFooter className="border-t border-slate-200 bg-white px-4 py-4 sm:px-6">
          <p className={form.formState.isValid ? "mr-auto text-xs font-semibold text-slate-500" : "mr-auto text-xs font-bold text-rose-600"}>
            {!form.formState.isValid
              ? t("academicConfigValidationHint")
              : calculationStatus === "active"
                ? t("academicConfigActivationFooter")
                : t("academicConfigSafeApplyHint")}
          </p>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{t("cancel")}</Button>
          <Button type="submit" form="academic-config-form" disabled={form.formState.isSubmitting || !form.formState.isValid}>
            <Save className="mr-2 h-4 w-4" />
            {form.formState.isSubmitting
              ? t("saving")
              : calculationStatus === "active"
                ? t("academicConfigSaveAndActivate")
                : t("academicConfigSaveDraft")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
