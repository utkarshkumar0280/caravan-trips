import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, ChevronDown, LogOut } from "lucide-react";
import { trip, useTripStore } from "../../store/useTripStore";
import { getTraveller, useSignedInId } from "../../store/selectors";
import { roleOf } from "../../lib/roles";
import { RoleBadge } from "../RoleBadge";
import { Avatar } from "../ui/Avatar";
import { cx } from "../../lib/cx";

/**
 * Who is signed in right now. Everything a person does, from ticking a
 * packing item to posting a comment, is recorded against this choice.
 * Until real accounts exist (onboarding), this is a demo sign-in: you can
 * switch to any of the four travellers, or sign out.
 */
export function TravellerSwitcher() {
  const currentUserId = useSignedInId();
  const setCurrentUser = useTripStore((s) => s.setCurrentUser);
  const signOut = useTripStore((s) => s.signOut);
  const roles = useTripStore((s) => s.roles);
  const removed = useTripStore((s) => s.removed);
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = getTraveller(currentUserId);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) =>
      event.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="listbox"
        className="flex items-center gap-2 rounded-full border border-alpine-200 bg-white py-1 pr-2 pl-1 transition hover:border-alpine-400 dark:border-slate-700 dark:bg-slate-900"
      >
        <Avatar travellerId={currentUserId} size="sm" />
        <span className="hidden text-sm font-medium sm:inline">
          {current.shortName}
        </span>
        <ChevronDown size={14} className="text-slate-400" />
      </button>

      {open ? (
        <div
          role="listbox"
          className="absolute right-0 z-30 mt-2 w-60 rounded-card border border-alpine-100 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900"
        >
          <p className="px-2 py-1.5 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
            Signed in as (demo)
          </p>
          {trip.travellers
            .filter((traveller) => !removed.includes(traveller.id))
            .map((traveller) => (
              <button
                key={traveller.id}
                type="button"
                role="option"
                aria-selected={traveller.id === currentUserId}
                onClick={() => {
                  setCurrentUser(traveller.id);
                  setOpen(false);
                }}
                className={cx(
                  "flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition",
                  traveller.id === currentUserId
                    ? "bg-alpine-50 dark:bg-slate-800"
                    : "hover:bg-alpine-50 dark:hover:bg-slate-800",
                )}
              >
                <Avatar travellerId={traveller.id} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {traveller.name}
                  </span>
                  <span className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    from {traveller.from}
                    <RoleBadge role={roleOf(roles, traveller.id)} />
                  </span>
                </span>
                {traveller.id === currentUserId ? (
                  <Check
                    size={15}
                    className="text-alpine-600 dark:text-alpine-300"
                  />
                ) : null}
              </button>
            ))}
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              signOut();
              navigate("/welcome");
            }}
            className="mt-1 flex w-full items-center gap-2.5 rounded-lg border-t border-alpine-100 px-2 pt-2.5 pb-2 text-left text-sm font-medium text-slate-600 transition hover:bg-alpine-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <LogOut size={15} />
            Sign out
          </button>
          <p className="px-2 pt-1 pb-1 text-[11px] text-slate-400">
            Everything stays on this device. Switch to post as someone else.
          </p>
        </div>
      ) : null}
    </div>
  );
}
