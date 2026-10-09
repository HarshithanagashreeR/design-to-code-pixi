import { STATUS_STYLE, type RiskStatus } from "@/lib/domain";
import { cn } from "@/lib/utils";

export function RiskBadge({ status, score }: { status: RiskStatus; score?: number }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold", STATUS_STYLE[status])}>
      {status === "Unknown" ? "No date" : status}{score !== undefined && <span className="opacity-75">· {score}</span>}
    </span>
  );
}

export function ScoreBar({ score }: { score: number }) {
  const tone = score >= 70 ? "bg-destructive" : score >= 40 ? "bg-warning" : "bg-primary";
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted" role="meter" aria-valuenow={score} aria-valuemin={0} aria-valuemax={100} aria-label="Waste risk score">
      <div className={cn("h-full rounded-full", tone)} style={{ width: `${score}%` }} />
    </div>
  );
}
