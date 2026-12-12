import { cn, parseNumericValue } from "@/lib/utils";

interface HoldTimeBadgeProps {
  value: string | null | undefined;
  showUnit?: boolean;
  className?: string;
}

export function HoldTimeBadge({
  value,
  showUnit = false,
  className,
}: HoldTimeBadgeProps) {
  if (!value || !value.trim()) {
    return <span className="text-muted-foreground/50">—</span>;
  }

  const num = parseNumericValue(value);
  if (num === null) {
    return <span className="font-mono text-sm text-foreground">{value}</span>;
  }

  let colorClasses: string;
  if (num >= 15) {
    // Red: >= 15 days
    colorClasses =
      "border-red-500/65 bg-red-500/15 text-red-600 dark:border-red-500/55 dark:bg-red-500/20 dark:text-red-300";
  } else if (num >= 7) {
    // Orange: >= 7 days
    colorClasses =
      "border-orange-500/65 bg-orange-500/15 text-orange-600 dark:border-orange-500/55 dark:bg-orange-500/20 dark:text-orange-300";
  } else if (num >= 3) {
    // Yellow: >= 3 days
    colorClasses =
      "border-yellow-500/70 bg-yellow-500/15 text-yellow-700 dark:border-yellow-400/55 dark:bg-yellow-500/20 dark:text-yellow-300";
  } else {
    // Green: < 3 days
    colorClasses =
      "border-emerald-500/65 bg-emerald-500/15 text-emerald-700 dark:border-emerald-500/55 dark:bg-emerald-500/20 dark:text-emerald-300";
  }

  return (
    <span
      className={cn(
        "inline-flex min-w-[56px] items-center justify-center rounded-md border px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums whitespace-nowrap",
        colorClasses,
        className
      )}
    >
      {value}
      {showUnit ? " วัน" : ""}
    </span>
  );
}
