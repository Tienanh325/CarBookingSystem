import { Car } from "lucide-react";

export function Brand({ compact = false, showTag = false }: { compact?: boolean; showTag?: boolean }) {
  return (
    <div className="brand" aria-label="GoRent Prestige">
      <span className="brand-mark" aria-hidden="true">
        <Car size={20} strokeWidth={2.2} />
      </span>
      {!compact && (
        <span className="brand-text">
          <span className="brand-name">
            GoRent <span className="brand-accent">Prestige</span>
          </span>
          {showTag && <span className="brand-tag">ACCESSIBLE LUXURY FLEET</span>}
        </span>
      )}
    </div>
  );
}
