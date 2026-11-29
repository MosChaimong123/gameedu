"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Tabs } from "@/components/ui/tabs";
import { requestClassroomNavigation } from "@/components/classroom/classroom-navigation-guard";
import type { ClassroomPageQuery } from "./classroom-page-query";

type ClassroomPageTabsProps = {
    defaultValue: ClassroomPageQuery["defaultTab"];
    children: React.ReactNode;
    className?: string;
};

const INTENT_PARAMS = [
    "focus",
    "highlightAssignmentId",
    "studentLookup",
    "manageStudentId",
    "historyStudentId",
    "rewardGamePin",
];

export function ClassroomPageTabs({ defaultValue, children, className }: ClassroomPageTabsProps) {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const [activeTab, setActiveTab] = useState(defaultValue);

    return (
        <Tabs
            value={activeTab}
            className={className}
            onValueChange={(tab) => {
                if (!requestClassroomNavigation()) return;
                setActiveTab(tab as ClassroomPageQuery["defaultTab"]);
                const next = new URLSearchParams(searchParams.toString());
                next.set("tab", tab);
                INTENT_PARAMS.forEach((param) => next.delete(param));
                if (tab !== "work") next.delete("work");
                if (tab !== "attendance") next.delete("attendance");
                router.replace(`${pathname}?${next.toString()}`, { scroll: false });
            }}
        >
            {children}
        </Tabs>
    );
}
