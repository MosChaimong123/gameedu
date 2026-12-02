/** Shared classroom theme helpers. Game/rank/Negamon helpers were removed with the game system. */

export function getThemeBgClass(theme?: string | null): string {
    if (!theme) return "from-brand-purple to-brand-sky";
    if (theme.startsWith("custom:")) return "";
    return theme;
}

export function getThemeHorizontalBgClass(theme?: string | null): string {
    if (!theme) return "bg-gradient-to-r from-brand-purple to-brand-sky";
    if (theme.startsWith("custom:")) return "";
    return `bg-gradient-to-r ${theme}`;
}

export function getThemeBgStyle(theme?: string | null): { backgroundImage?: string } {
    if (!theme || !theme.startsWith("custom:")) return {};
    const parts = theme.replace("custom:", "").split(",");
    return { backgroundImage: `linear-gradient(to right, ${parts[0] || "#f43f8a"}, ${parts[1] || "#22d3ee"})` };
}

const THEME_HUE_TO_HEX: Record<string, string> = {
    blue: "#3b82f6", indigo: "#6366f1", violet: "#8b5cf6", purple: "#a855f7", fuchsia: "#d946ef",
    pink: "#ec4899", rose: "#f43f5e", red: "#ef4444", orange: "#f97316", amber: "#f59e0b",
    yellow: "#eab308", lime: "#84cc16", green: "#22c55e", emerald: "#10b981", teal: "#14b8a6",
    cyan: "#06b6d4", sky: "#0ea5e9", slate: "#64748b", stone: "#78716c", neutral: "#737373",
    zinc: "#71717a", gray: "#6b7280",
};

export function getThemeAccentColor(theme?: string | null): string {
    if (!theme) return "#f43f8a";
    const trimmed = theme.trim();
    if (trimmed.startsWith("custom:")) {
        const first = trimmed.slice("custom:".length).split(",")[0]?.trim() ?? "";
        if (/^#[0-9a-fA-F]{3,8}$/.test(first)) return first.slice(0, 7);
        if (/^[0-9a-fA-F]{6}$/.test(first)) return `#${first}`;
        return "#f43f8a";
    }
    const hue = trimmed.match(/from-([a-z]+)-/)?.[1];
    return (hue && THEME_HUE_TO_HEX[hue]) || "#f43f8a";
}

export function getThemeAccentRgba(theme: string | null | undefined, alpha: number): string {
    let hex = getThemeAccentColor(theme).replace("#", "");
    if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");
    if (hex.length !== 6 || Number.isNaN(parseInt(hex, 16))) return `rgba(244,63,138,${alpha})`;
    return `rgba(${parseInt(hex.slice(0, 2), 16)},${parseInt(hex.slice(2, 4), 16)},${parseInt(hex.slice(4, 6), 16)},${alpha})`;
}

export function getClassroomTheme(theme?: string | null) {
    return { themeClass: getThemeBgClass(theme), themeStyle: getThemeBgStyle(theme) };
}

export function getThemeTextClass(theme?: string | null): string {
    if (!theme) return "from-brand-purple to-brand-sky";
    if (theme.startsWith("custom:")) return "";
    return theme;
}
