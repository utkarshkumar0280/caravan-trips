import { useMemo, useState } from "react";
import { Check, X } from "lucide-react";
import type {
  Expense,
  ExpenseCategory,
  ExpenseStatus,
  Split,
} from "../../types/trip";
import { trip, useTripStore } from "../../store/useTripStore";
import { useSignedInId } from "../../store/selectors";
import { CATEGORIES } from "../../lib/categories";
import { exactSplitError } from "../../lib/split";
import { formatMoney, paiseToRupees, rupeesToPaise } from "../../lib/money";
import { toISODate } from "../../lib/dates";
import { Avatar } from "../ui/Avatar";
import { Button } from "../ui/Button";
import { Field, Select, TextArea, TextInput } from "../ui/Field";
import { cx } from "../../lib/cx";

type SplitMode = Split["mode"];

interface ExpenseFormProps {
  /** Pass an existing expense to edit it; omit to add a new one. */
  expense?: Expense;
  onDone: () => void;
}

export function ExpenseForm({ expense, onDone }: ExpenseFormProps) {
  const currentUserId = useSignedInId();
  const addExpense = useTripStore((s) => s.addExpense);
  const updateExpense = useTripStore((s) => s.updateExpense);

  const [desc, setDesc] = useState(expense?.desc ?? "");
  const [amount, setAmount] = useState(
    expense ? String(paiseToRupees(expense.amount)) : "",
  );
  const [paidBy, setPaidBy] = useState(expense?.paidBy ?? currentUserId);
  const [categoryId, setCategoryId] = useState<ExpenseCategory>(
    expense?.category ?? "food",
  );
  const [status, setStatus] = useState<ExpenseStatus>(
    expense?.status ?? "paid",
  );
  const [date, setDate] = useState(expense?.date ?? toISODate());
  const [dayId, setDayId] = useState(expense?.dayId ?? "");
  const [note, setNote] = useState(expense?.note ?? "");
  const [mode, setMode] = useState<SplitMode>(expense?.split.mode ?? "equal");

  // A new expense is shared by the people still in the trip. Someone an admin
  // removed keeps their old expenses, but is not added to new ones.
  const removed = useTripStore((s) => s.removed);
  const [participants, setParticipants] = useState<string[]>(() =>
    expense?.split.mode === "equal"
      ? expense.split.participants
      : trip.travellers.map((t) => t.id).filter((id) => !removed.includes(id)),
  );
  const [weights, setWeights] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      trip.travellers.map((t) => [
        t.id,
        expense?.split.mode === "weighted"
          ? String(expense.split.weights[t.id] ?? "")
          : removed.includes(t.id)
            ? "0"
            : "1",
      ]),
    ),
  );
  const [exact, setExact] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      trip.travellers.map((t) => [
        t.id,
        expense?.split.mode === "exact" && expense.split.shares[t.id] != null
          ? String(paiseToRupees(expense.split.shares[t.id]))
          : "",
      ]),
    ),
  );

  const amountPaise = rupeesToPaise(amount || 0);

  const split: Split | null = useMemo(() => {
    if (mode === "equal") {
      return participants.length ? { mode: "equal", participants } : null;
    }
    if (mode === "weighted") {
      const entries = Object.entries(weights)
        .map(([id, value]) => [id, Number(value)] as const)
        .filter(([, value]) => Number.isFinite(value) && value > 0);
      return entries.length
        ? { mode: "weighted", weights: Object.fromEntries(entries) }
        : null;
    }
    const entries = Object.entries(exact)
      .filter(([, value]) => value.trim() !== "")
      .map(([id, value]) => [id, rupeesToPaise(value)] as const);
    return entries.length
      ? { mode: "exact", shares: Object.fromEntries(entries) }
      : null;
  }, [mode, participants, weights, exact]);

  const exactError =
    split?.mode === "exact" ? exactSplitError(amountPaise, split.shares) : null;

  const problem = !desc.trim()
    ? "Give it a name"
    : amountPaise <= 0
      ? "Enter an amount"
      : !split
        ? "Pick who it is split between"
        : exactError;

  const submit = () => {
    if (problem || !split) return;
    const payload = {
      date,
      dayId: dayId || null,
      desc: desc.trim(),
      category: categoryId,
      amount: amountPaise,
      paidBy,
      split,
      status,
      isEstimate: status === "planned" ? (expense?.isEstimate ?? false) : false,
      note: note.trim() || undefined,
    };
    if (expense) updateExpense(expense.id, payload);
    else addExpense(payload);
    onDone();
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="What was it for?" className="sm:col-span-2">
          {(id) => (
            <TextInput
              id={id}
              value={desc}
              autoFocus
              placeholder="Dinner in Tosh, taxi advance, Solang sledging..."
              onChange={(event) => setDesc(event.target.value)}
            />
          )}
        </Field>

        <Field
          label="Amount in rupees"
          hint={amountPaise > 0 ? formatMoney(amountPaise) : undefined}
        >
          {(id) => (
            <TextInput
              id={id}
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={amount}
              placeholder="0"
              onChange={(event) => setAmount(event.target.value)}
            />
          )}
        </Field>

        <Field label="Who paid?">
          {(id) => (
            <Select
              id={id}
              value={paidBy}
              onChange={(event) => setPaidBy(event.target.value)}
            >
              {trip.travellers.map((traveller) => (
                <option key={traveller.id} value={traveller.id}>
                  {traveller.name}
                </option>
              ))}
            </Select>
          )}
        </Field>

        <Field label="Category">
          {(id) => (
            <Select
              id={id}
              value={categoryId}
              onChange={(event) =>
                setCategoryId(event.target.value as ExpenseCategory)
              }
            >
              {CATEGORIES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.emoji} {item.label}
                </option>
              ))}
            </Select>
          )}
        </Field>

        <Field
          label="Status"
          hint={
            status === "planned"
              ? "Counts toward the budget, not toward balances"
              : undefined
          }
        >
          {(id) => (
            <Select
              id={id}
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as ExpenseStatus)
              }
            >
              <option value="paid">Paid</option>
              <option value="planned">Planned</option>
            </Select>
          )}
        </Field>

        <Field label="Date">
          {(id) => (
            <TextInput
              id={id}
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          )}
        </Field>

        <Field label="Link to a day" hint="Optional">
          {(id) => (
            <Select
              id={id}
              value={dayId}
              onChange={(event) => setDayId(event.target.value)}
            >
              <option value="">No particular day</option>
              {trip.days.map((day) => (
                <option key={day.id} value={day.id}>
                  Day {day.dayNumber}: {day.title}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>

      <div>
        <p className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-300">
          Split
        </p>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {(
            [
              ["equal", "Equally"],
              ["weighted", "By shares"],
              ["exact", "Exact amounts"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setMode(id)}
              className={cx(
                "rounded-full border px-3 py-1 text-xs font-medium transition",
                mode === id
                  ? "border-alpine-700 bg-alpine-800 text-white"
                  : "border-alpine-200 text-slate-600 hover:border-alpine-400 dark:border-slate-700 dark:text-slate-300",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {mode === "equal" ? (
          <div className="flex flex-wrap gap-1.5">
            {trip.travellers.map((traveller) => {
              const on = participants.includes(traveller.id);
              return (
                <button
                  key={traveller.id}
                  type="button"
                  onClick={() =>
                    setParticipants((current) =>
                      on
                        ? current.filter((id) => id !== traveller.id)
                        : [...current, traveller.id],
                    )
                  }
                  className={cx(
                    "inline-flex items-center gap-1.5 rounded-full border py-1 pr-2.5 pl-1 text-xs font-medium transition",
                    on
                      ? "border-alpine-400 bg-alpine-50 text-alpine-900 dark:border-alpine-600 dark:bg-alpine-900/40 dark:text-alpine-100"
                      : "border-alpine-200 text-slate-400 dark:border-slate-700",
                  )}
                >
                  <Avatar
                    travellerId={traveller.id}
                    size="xs"
                    className={on ? "" : "opacity-40"}
                  />
                  {traveller.shortName}
                  {on ? <Check size={12} /> : null}
                </button>
              );
            })}
          </div>
        ) : null}

        {mode === "weighted" ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {trip.travellers.map((traveller) => (
              <label key={traveller.id} className="flex items-center gap-2">
                <Avatar travellerId={traveller.id} size="xs" />
                <span className="w-16 text-xs">{traveller.shortName}</span>
                <TextInput
                  type="number"
                  min="0"
                  step="1"
                  value={weights[traveller.id]}
                  onChange={(event) =>
                    setWeights((current) => ({
                      ...current,
                      [traveller.id]: event.target.value,
                    }))
                  }
                />
              </label>
            ))}
            <p className="text-xs text-slate-500 sm:col-span-2 dark:text-slate-400">
              Shares, not rupees. Set 0 for anyone not involved.
            </p>
          </div>
        ) : null}

        {mode === "exact" ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {trip.travellers.map((traveller) => (
              <label key={traveller.id} className="flex items-center gap-2">
                <Avatar travellerId={traveller.id} size="xs" />
                <span className="w-16 text-xs">{traveller.shortName}</span>
                <TextInput
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0"
                  value={exact[traveller.id]}
                  onChange={(event) =>
                    setExact((current) => ({
                      ...current,
                      [traveller.id]: event.target.value,
                    }))
                  }
                />
              </label>
            ))}
            <p
              className={cx(
                "text-xs sm:col-span-2",
                exactError
                  ? "text-red-600 dark:text-red-400"
                  : "text-slate-500 dark:text-slate-400",
              )}
            >
              {exactError
                ? `These add up ${exactError}.`
                : "The parts must add up to the total."}
            </p>
          </div>
        ) : null}
      </div>

      <Field label="Note" hint="Optional">
        {(id) => (
          <TextArea
            id={id}
            rows={2}
            value={note}
            placeholder="Anything the others should know about this one"
            onChange={(event) => setNote(event.target.value)}
          />
        )}
      </Field>

      <div className="flex items-center justify-between gap-3 border-t border-alpine-100 pt-3 dark:border-slate-800">
        <p className="text-xs text-red-600 dark:text-red-400">
          {problem && desc ? problem : ""}
        </p>
        <div className="flex gap-2">
          <Button variant="ghost" icon={<X size={14} />} onClick={onDone}>
            Cancel
          </Button>
          <Button
            variant="primary"
            icon={<Check size={14} />}
            onClick={submit}
            disabled={Boolean(problem)}
          >
            {expense ? "Save changes" : "Add expense"}
          </Button>
        </div>
      </div>
    </div>
  );
}
