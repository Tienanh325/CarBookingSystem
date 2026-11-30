import { Car } from "lucide-react";

export function Brand({ compact = false, showTag = false }: { compact?: boolean; showTag?: boolean }) {
  return (
    <div className="brand" aria-label="GoRent">
      <span className="brand-mark" aria-hidden="true">
        <Car size={20} strokeWidth={2.4} />
      </span>
      {!compact && (
        <span className="brand-text">
          <span className="brand-name">GoRent</span>
          {showTag && <span className="brand-tag">3-in-1 Mobility</span>}
        </span>
      )}
    </div>
  );
}
