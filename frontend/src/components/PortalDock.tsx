import { useEffect } from "react";
import type { LucideIcon } from "lucide-react";

type Shortcut = { label: string; icon: LucideIcon; active: boolean; open: () => void; count?: number };
export function PortalDock({
  items,
  tab,
  customer = false
}: {
  items: Shortcut[];
  tab: string;
  customer?: boolean;
}) {
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [tab]);
  const visible = customer ? "xl:hidden" : "lg:hidden";
  return (
    <>
      <nav
        aria-label="Thao tác nhanh"
        className={
          visible +
          " fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 bg-white shadow-[0_-6px_24px_rgba(15,23,42,0.06)] pb-[env(safe-area-inset-bottom)]"
        }
      >
        <div className="flex max-w-2xl mx-auto gap-1 p-1.5">
          {items.map(({ label, icon: Icon, active, open, count }) => (
            <button
              type="button"
              key={label}
              aria-current={active ? "page" : undefined}
              onClick={open}
              className={
                "flex-1 min-w-0 rounded-xl flex flex-col items-center justify-center gap-1 min-h-14 text-[11px] font-semibold " +
                (active ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100")
              }
            >
              <span className="relative">
                <Icon size={20} aria-hidden />
                {!!count && (
                  <span className="absolute -top-1.5 -right-3 min-w-4 h-4 rounded-full bg-amber-300 text-slate-950 text-[10px]">
                    {count}
                  </span>
                )}
              </span>
              {label}
            </button>
          ))}
        </div>
      </nav>
    </>
  );
}
