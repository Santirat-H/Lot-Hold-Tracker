import { getStatusColor } from "@/lib/colors";
import { cn } from "@/lib/utils";

interface StatusBadgeProps {
  name: string | null | undefined;
  color: string | null | undefined;
  isClosed?: boolean;
  className?: string;
}

export function StatusBadge({ name, color, className }: StatusBadgeProps) {
  if (!name) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md border border-dashed border-muted-foreground/40 bg-muted/40 px-2 py-0.5 text-[11px] font-medium text-muted-foreground whitespace-nowrap",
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
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        palette.badge,
        className
      )}
    >
      <span className={cn("size-1.5 rounded-full shrink-0", palette.dot)} />
      {name}
    </span>
  );
}
