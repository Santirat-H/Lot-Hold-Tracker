import { useMemo, useState } from "react";
import { ChevronDown, MessageSquareText, Search, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { CommentFacet } from "@/lib/types";
import { cn } from "@/lib/utils";

interface CommentFilterDropdownProps {
  options: CommentFacet[];
  selected: string[];
  onChange: (next: string[]) => void;
}

const MAX_VISIBLE_OPTIONS = 200;

export function CommentFilterDropdown({
  options,
  selected,
  onChange,
}: CommentFilterDropdownProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const selectedSet = useMemo(() => new Set(selected), [selected]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? options.filter((o) => o.value.toLowerCase().includes(q))
      : options;

    // When not actively searching, float selected comments to the top for easy unchecking
    if (!q && selected.length > 0) {
      return [...list].sort((a, b) => {
        const aSel = selectedSet.has(a.value) ? 0 : 1;
        const bSel = selectedSet.has(b.value) ? 0 : 1;
        return aSel - bSel;
      });
    }
    return list;
  }, [options, query, selected.length, selectedSet]);

  const visibleList = filtered.slice(0, MAX_VISIBLE_OPTIONS);

  const toggleItem = (value: string) => {
    if (selectedSet.has(value)) {
      onChange(selected.filter((v) => v !== value));
    } else {
      onChange([...selected, value]);
    }
  };

  const selectAllMatched = () => {
    const merged = new Set(selected);
    for (const item of filtered) merged.add(item.value);
    onChange(Array.from(merged));
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className={cn(
            "h-9 gap-2 px-3.5 text-sm font-normal",
            selected.length > 0 && "border-pink-500/60 bg-pink-500/5"
          )}
        >
          <MessageSquareText className="size-4 text-muted-foreground" />
          <span>Comment</span>
          {selected.length > 0 && (
            <Badge
              variant="secondary"
              className="rounded-full bg-pink-500/20 px-2 py-0 text-xs font-semibold text-pink-600 dark:text-pink-300"
            >
              {selected.length}
            </Badge>
          )}
          <ChevronDown className="size-4 opacity-50" />
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        className="w-[360px] sm:w-[420px] p-0 overflow-hidden"
      >
        {/* Search bar inside dropdown */}
        <div className="border-b p-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ค้นหาข้อความ Comment..."
              className="h-9 pl-9 pr-8 text-sm"
              autoFocus
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground cursor-pointer"
                aria-label="ล้างคำค้นหา Comment"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <div className="mt-2 flex items-center justify-between px-0.5 text-xs text-muted-foreground">
            <span>
              พบ {filtered.length.toLocaleString()} ข้อความ
              {selected.length > 0 ? ` · เลือก ${selected.length}` : ""}
            </span>
            <div className="flex items-center gap-2.5">
              {query.trim() && filtered.length > 0 && (
                <button
                  type="button"
                  onClick={selectAllMatched}
                  className="text-foreground hover:underline cursor-pointer"
                >
                  เลือกที่ค้นเจอ
                </button>
              )}
              {selected.length > 0 && (
                <button
                  type="button"
                  onClick={() => onChange([])}
                  className="text-rose-500 hover:underline cursor-pointer"
                >
                  ล้างทั้งหมด
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Multi-select checkbox list */}
        <div className="max-h-72 overflow-y-auto p-1.5">
          {options.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              ยังไม่มีข้อมูล Comment ในระบบ
            </p>
          ) : visibleList.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              ไม่พบ Comment ที่ตรงกับ "{query}"
            </p>
          ) : (
            <div className="space-y-0.5">
              {visibleList.map((opt) => {
                const checked = selectedSet.has(opt.value);
                return (
                  <label
                    key={opt.value}
                    className={cn(
                      "flex cursor-pointer items-start gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors hover:bg-accent",
                      checked && "bg-accent/60"
                    )}
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={() => toggleItem(opt.value)}
                      className="mt-0.5"
                    />
                    <span
                      className="min-w-0 flex-1 break-words line-clamp-2 leading-snug text-foreground"
                      title={opt.value}
                    >
                      {opt.value}
                    </span>
                    <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-xs tabular-nums text-muted-foreground">
                      {opt.lotCount}
                    </span>
                  </label>
                );
              })}

              {filtered.length > MAX_VISIBLE_OPTIONS && (
                <p className="px-2 py-2 text-center text-xs text-muted-foreground">
                  แสดง {MAX_VISIBLE_OPTIONS} จาก {filtered.length} รายการ — พิมพ์ค้นหาเพื่อกรองเพิ่มเติม
                </p>
              )}
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
