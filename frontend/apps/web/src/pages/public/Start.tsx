import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Sparkles, UserPlus } from "lucide-react";
import { trip, useTripStore } from "../../store/useTripStore";
import { roleOf } from "../../lib/roles";
import { Avatar } from "../../components/ui/Avatar";
import { Card } from "../../components/ui/Card";
import { Button } from "../../components/ui/Button";
import { RoleBadge } from "../../components/RoleBadge";
import { PublicShell } from "./PublicShell";

/*
  Where "Get started" leads. Two ways in:

  1. New here: create your account and your first trip. This is the spot for
     ONBOARDING, which we build next. For now the button is switched off.
  2. Try the demo: sign in as one of the four friends on the Himalayan trip.
     This is a pretend sign-in so the trip pages can be explored and tested.
*/

export function Start() {
  const setCurrentUser = useTripStore((s) => s.setCurrentUser);
  const roles = useTripStore((s) => s.roles);
  const removed = useTripStore((s) => s.removed);
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "/";

  return (
    <PublicShell>
      <Link
        to="/welcome"
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-alpine-800 dark:text-slate-400 dark:hover:text-white"
      >
        <ArrowLeft size={15} />
        Back
      </Link>

      <h1 className="font-display mt-4 text-3xl font-bold">
        Let's get you started
      </h1>
      <p className="mt-2 text-slate-600 dark:text-slate-300">
        Start your own trip, or look around a trip that is already planned.
      </p>

      <div className="mt-8 grid gap-5 lg:grid-cols-2">
        {/* ONBOARDING GOES HERE: sign up, then create or join a trip. */}
        <Card className="flex flex-col p-6">
          <UserPlus
            size={24}
            className="text-alpine-600 dark:text-alpine-300"
          />
          <h2 className="mt-3 text-lg font-semibold">New to Caravan Trips?</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Create your account, then start a trip. You will be its admin, so
            you can add your friends and choose who else can manage the crew.
          </p>
          <div className="flex-1" />
          <Button variant="primary" className="mt-6 self-start" disabled>
            Create an account
          </Button>
          <p className="mt-2 text-xs text-slate-400">
            Coming soon: this is where onboarding will go.
          </p>
        </Card>

        <Card className="p-6">
          <Sparkles
            size={24}
            className="text-bonfire-600 dark:text-bonfire-400"
          />
          <h2 className="mt-3 text-lg font-semibold">Try the demo trip</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {trip.trip.name}: four friends, eight days in the Himalayas. Pick
            who you want to be. This is a pretend sign-in, so you can switch
            person or sign out at any time.
          </p>
          <ul className="mt-4 space-y-2">
            {trip.travellers
              .filter((traveller) => !removed.includes(traveller.id))
              .map((traveller) => (
                <li key={traveller.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentUser(traveller.id);
                      navigate(from, { replace: true });
                    }}
                    className="flex w-full items-center gap-3 rounded-lg border border-alpine-100 px-3 py-2.5 text-left transition hover:border-alpine-300 hover:bg-alpine-50 dark:border-slate-800 dark:hover:border-alpine-700 dark:hover:bg-slate-800"
                  >
                    <Avatar travellerId={traveller.id} size="md" />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">
                        Continue as {traveller.shortName}
                      </span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">
                        {traveller.name} · from {traveller.from}
                      </span>
                    </span>
                    <RoleBadge role={roleOf(roles, traveller.id)} />
                    <ArrowRight size={16} className="text-slate-400" />
                  </button>
                </li>
              ))}
          </ul>
        </Card>
      </div>
    </PublicShell>
  );
}
