import { Leaf } from "lucide-react";

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-forest-gradient text-lime shadow-sm">
        <Leaf className="h-4 w-4" />
      </span>
      {!compact && <span className="text-base font-extrabold tracking-tight">WasteWise<span className="text-primary"> AI</span></span>}
    </span>
  );
}
