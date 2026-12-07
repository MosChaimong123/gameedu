"use client"

import { useLanguage } from "@/components/providers/language-provider"
import { TabsTrigger } from "@/components/ui/tabs"
import { MessageCircleMore } from "lucide-react"

export function TranslatedTabsTriggers() {
    const { t } = useLanguage()
    const triggerClassName =
        "min-h-10 rounded-xl px-4 py-2 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950 data-[state=active]:bg-white data-[state=active]:text-slate-950 data-[state=active]:shadow-sm"
    return (
        <>
            <TabsTrigger className={triggerClassName} value="overview" suppressHydrationWarning>
                {t("classroomNavOverview")}
            </TabsTrigger>
            <TabsTrigger className={triggerClassName} value="students" suppressHydrationWarning>
                {t("classroomNavStudents")}
            </TabsTrigger>
            <TabsTrigger className={triggerClassName} value="work" suppressHydrationWarning>
                {t("classroomNavWork")}
            </TabsTrigger>
            <TabsTrigger className={triggerClassName} value="line-work" suppressHydrationWarning>
                <MessageCircleMore className="mr-1.5 h-4 w-4 text-emerald-600" />
                {t("classroomNavLineWork")}
            </TabsTrigger>
            <TabsTrigger className={triggerClassName} value="attendance" suppressHydrationWarning>
                {t("classroomNavAttendanceBehavior")}
            </TabsTrigger>
            <TabsTrigger className={triggerClassName} value="results" suppressHydrationWarning>
                {t("classroomNavResults")}
            </TabsTrigger>
            <TabsTrigger className={triggerClassName} value="board" suppressHydrationWarning>
                {t("classroomNavBoard")}
            </TabsTrigger>
        </>
    )
}
