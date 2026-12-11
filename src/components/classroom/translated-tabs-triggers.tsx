"use client"

import { useLanguage } from "@/components/providers/language-provider"
import { TabsTrigger } from "@/components/ui/tabs"
import { MessageCircleMore } from "lucide-react"
import { CLASSROOM_TAB_TRIGGER_CLASS } from "./classroom-ui"

export function TranslatedTabsTriggers() {
    const { t } = useLanguage()
    const triggerClassName = CLASSROOM_TAB_TRIGGER_CLASS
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
                <MessageCircleMore className="mr-1.5 h-4 w-4 text-emerald-600 group-data-[state=active]:text-white" />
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
