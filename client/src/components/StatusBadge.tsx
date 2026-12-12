import { getStatusColor } from "@/lib/colors";
import { cn } from "@/lib/utils";

interface StatusBadgeProps {
  name: string | null | undefined;
  color: string | null | undefined;
  className?: string;
}

export function StatusBadge({ name, color, className }: StatusBadgeProps) {
  if (!name) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-2 rounded-full border border-dashed border-muted-foreground/35 bg-muted/30 px-2.5 py-1 text-xs font-medium text-muted-foreground whitespace-nowrap",
          className
        )}
      >
        <span className="size-1.5 rounded-full bg-muted-foreground/50" />
        ยังไม่ลงสถานะ
      </span>
    );
  }

  const palette = getStatusColor(color);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-medium whitespace-nowrap",
        palette.badge,
        className
      )}
    >
      <span className={cn("size-1.5 rounded-full shrink-0", palette.dot)} />
      {name}
    </span>
  );
}
