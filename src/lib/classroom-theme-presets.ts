export const CLASSROOM_THEME_PRESETS = [
  { name: "Ocean Blue", value: "from-blue-500 to-cyan-500" },
  { name: "Sky Breeze", value: "from-sky-400 to-blue-400" },
  { name: "Teal Wave", value: "from-teal-500 to-cyan-600" },
  { name: "Mint Fresh", value: "from-emerald-500 to-teal-400" },
  { name: "Elven Forest", value: "from-green-600 to-emerald-700" },
  { name: "Lime Energy", value: "from-lime-500 to-green-500" },
  { name: "Golden Glory", value: "from-amber-400 to-orange-500" },
  { name: "Sunset Glow", value: "from-orange-400 to-pink-500" },
  { name: "Dragon Fire", value: "from-red-500 to-orange-500" },
  { name: "Rose Garden", value: "from-pink-500 to-rose-600" },
  { name: "Sakura Pink", value: "from-pink-400 to-rose-400" },
  { name: "Royal Purple", value: "from-violet-500 to-purple-700" },
  { name: "Indigo Night", value: "from-indigo-600 to-indigo-950" },
  { name: "Midnight", value: "from-blue-900 to-violet-950" },
  { name: "Dark Knight", value: "from-slate-700 to-slate-950" },
  { name: "Silver Cloud", value: "from-slate-400 to-slate-600" },
] as const;

export const DEFAULT_CLASSROOM_THEME = CLASSROOM_THEME_PRESETS[0].value;

