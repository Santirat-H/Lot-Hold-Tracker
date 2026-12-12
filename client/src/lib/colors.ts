export interface StatusColorOption {
  id: string;
  label: string;
  dot: string;
  badge: string;
}

export const STATUS_COLORS: StatusColorOption[] = [
  {
    id: "blue",
    label: "Blue",
    dot: "bg-blue-500",
    badge:
      "bg-blue-500/15 text-blue-700 border-blue-500/30 dark:text-blue-300 dark:bg-blue-500/20 dark:border-blue-500/35",
  },
  {
    id: "sky",
    label: "Sky",
    dot: "bg-sky-500",
    badge:
      "bg-sky-500/15 text-sky-700 border-sky-500/30 dark:text-sky-300 dark:bg-sky-500/20 dark:border-sky-500/35",
  },
  {
    id: "cyan",
    label: "Cyan",
    dot: "bg-cyan-500",
    badge:
      "bg-cyan-500/15 text-cyan-700 border-cyan-500/30 dark:text-cyan-300 dark:bg-cyan-500/20 dark:border-cyan-500/35",
  },
  {
    id: "emerald",
    label: "Green",
    dot: "bg-emerald-500",
    badge:
      "bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:text-emerald-300 dark:bg-emerald-500/20 dark:border-emerald-500/35",
  },
  {
    id: "amber",
    label: "Amber",
    dot: "bg-amber-500",
    badge:
      "bg-amber-500/15 text-amber-800 border-amber-500/30 dark:text-amber-300 dark:bg-amber-500/20 dark:border-amber-500/35",
  },
  {
    id: "orange",
    label: "Orange",
    dot: "bg-orange-500",
    badge:
      "bg-orange-500/15 text-orange-700 border-orange-500/30 dark:text-orange-300 dark:bg-orange-500/20 dark:border-orange-500/35",
  },
  {
    id: "rose",
    label: "Red",
    dot: "bg-rose-500",
    badge:
      "bg-rose-500/15 text-rose-700 border-rose-500/30 dark:text-rose-300 dark:bg-rose-500/20 dark:border-rose-500/35",
  },
  {
    id: "violet",
    label: "Violet",
    dot: "bg-violet-500",
    badge:
      "bg-violet-500/15 text-violet-700 border-violet-500/30 dark:text-violet-300 dark:bg-violet-500/20 dark:border-violet-500/35",
  },
  {
    id: "pink",
    label: "Pink",
    dot: "bg-pink-500",
    badge:
      "bg-pink-500/15 text-pink-700 border-pink-500/30 dark:text-pink-300 dark:bg-pink-500/20 dark:border-pink-500/35",
  },
  {
    id: "slate",
    label: "Neutral",
    dot: "bg-zinc-500",
    badge:
      "bg-zinc-500/15 text-zinc-700 border-zinc-500/30 dark:text-zinc-300 dark:bg-zinc-500/20 dark:border-zinc-500/35",
  },
];

export function getStatusColor(colorId: string | null | undefined): StatusColorOption {
  return STATUS_COLORS.find((c) => c.id === colorId) ?? STATUS_COLORS[STATUS_COLORS.length - 1];
}
