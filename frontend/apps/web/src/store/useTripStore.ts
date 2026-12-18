import { create } from "zustand";
import { persist } from "zustand/middleware";
import { tripSeed } from "../data/loadTrip";
import type {
  Budgets,
  CheckState,
  Comment,
  CommentTarget,
  Expense,
  Invite,
  Settlement,
  TripData,
} from "../types/trip";
import { SCHEMA_VERSION } from "../types/trip";
import {
  activeAdapter,
  createPersistStorage,
  LEGACY_LOCAL_STORAGE_KEY,
  withLocalStorageMigration,
} from "./storage";
import { expenseEvents } from "../sync/events";
import {
  canAddBack,
  canAddMembers,
  initialRoles,
  makeAdmin,
  removeAdmin,
  removeMember,
  type Roles,
} from "../lib/roles";

const STORAGE_KEY = "caravan-trips/trip";

/**
 * Who is signed in lives in sessionStorage, not with the trip data. It lasts
 * while the tab is open (a refresh keeps you in), and a new tab or a fresh
 * `npm run dev` starts signed out on the Get started page.
 */
const SESSION_KEY = "caravan-trips/signed-in-as";

function readSession(): string | null {
  try {
    const id = globalThis.sessionStorage?.getItem(SESSION_KEY) ?? null;
    return id && tripSeed.travellers.some((t) => t.id === id) ? id : null;
  } catch {
    return null;
  }
}

function writeSession(id: string | null): void {
  try {
    if (id) globalThis.sessionStorage?.setItem(SESSION_KEY, id);
    else globalThis.sessionStorage?.removeItem(SESSION_KEY);
  } catch {
    // Storage blocked: you stay signed in until the page reloads. That is fine.
  }
}

/** Per-person checklist items are tracked per traveller; shared ones once. */
export function checkKey(itemId: string, travellerId?: string | null): string {
  return travellerId ? `${itemId}::${travellerId}` : itemId;
}

export interface TripState {
  /**
   * Who is signed in, or null when nobody is. Drives comments, ticks and new
   * expenses. The app opens with null and shows the Get started page.
   */
  currentUserId: string | null;
  expenses: Expense[];
  settlements: Settlement[];
  comments: Comment[];
  checks: Record<string, CheckState>;
  budgets: Budgets;
  /** Admin or crew, per traveller (ADR-0020). */
  roles: Roles;
  /** People an admin added who have not joined yet. */
  invites: Invite[];
  /**
   * Travellers an admin removed. They can no longer sign in or act, but their
   * expenses and balances stay so the money still adds up and they can be
   * paid back or pay what they owe.
   */
  removed: string[];
  theme: "light" | "dark";

  /** Demo sign-in: pick one of the seed travellers. */
  setCurrentUser: (id: string) => void;
  signOut: () => void;
  setTheme: (theme: "light" | "dark") => void;

  addExpense: (
    expense: Omit<Expense, "id" | "createdBy" | "createdAt">,
  ) => string;
  updateExpense: (id: string, patch: Partial<Omit<Expense, "id">>) => void;
  removeExpense: (id: string) => void;
  markExpensePaid: (id: string, amount?: number, paidBy?: string) => void;

  addSettlement: (settlement: Omit<Settlement, "id" | "createdAt">) => void;
  removeSettlement: (id: string) => void;

  addComment: (
    targetType: CommentTarget,
    targetId: string,
    text: string,
  ) => void;
  editComment: (id: string, text: string) => void;
  removeComment: (id: string) => void;
  toggleReaction: (commentId: string, emoji: string) => void;

  toggleCheck: (itemId: string, travellerId?: string | null) => void;

  setPersonalBudget: (travellerId: string, paise: number | null) => void;
  setGroupBudget: (paise: number | null) => void;

  /** Admins only. Returns false, and changes nothing, if the rule says no. */
  addMember: (name: string) => boolean;
  /** Admins only, and only for someone who is crew today. */
  promoteToAdmin: (travellerId: string) => boolean;
  /** Admins only, and never the last admin. Works on yourself too (step down). */
  demoteAdmin: (travellerId: string) => boolean;
  /** Admins only, never yourself. */
  removeMember: (travellerId: string) => boolean;
  /** Admins only. The person comes back as crew. */
  addBackMember: (travellerId: string) => boolean;
  /** Admins only. */
  cancelInvite: (inviteId: string) => boolean;

  resetToSeed: () => void;
}

/** Only the parts worth saving. Actions are rebuilt on every load. */
export type PersistedTripState = Pick<
  TripState,
  | "expenses"
  | "settlements"
  | "comments"
  | "checks"
  | "budgets"
  | "roles"
  | "invites"
  | "removed"
  | "theme"
>;

function makeId(prefix: string): string {
  const random =
    globalThis.crypto?.randomUUID?.().slice(0, 8) ??
    Math.random().toString(36).slice(2, 10);
  return `${prefix}-${random}`;
}

/** Everything an action needs to know who did it. Signed out means no. */
function signedIn(id: string | null): string {
  if (!id) throw new Error("Sign in first: nobody is signed in.");
  return id;
}

/** The trip data as it ships. Who is signed in is not part of it. */
function seedState(seed: TripData) {
  return {
    expenses: seed.expenses,
    settlements: seed.settlements,
    comments: seed.comments,
    checks: {} as Record<string, CheckState>,
    budgets: seed.budgets,
    roles: initialRoles(
      seed.travellers.map((t) => t.id),
      seed.trip.createdBy,
    ),
    invites: [] as Invite[],
    removed: [] as string[],
  };
}

function prefersDark(): "light" | "dark" {
  return globalThis.matchMedia?.("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export const useTripStore = create<TripState>()(
  persist<TripState, [], [], PersistedTripState>(
    (set, get) => ({
      ...seedState(tripSeed),
      currentUserId: readSession(),
      theme: prefersDark(),

      setCurrentUser: (id) => {
        writeSession(id);
        set({ currentUserId: id });
      },
      signOut: () => {
        writeSession(null);
        set({ currentUserId: null });
      },
      setTheme: (theme) => set({ theme }),

      addExpense: (expense) => {
        const created: Expense = {
          ...expense,
          id: makeId("ex"),
          createdBy: signedIn(get().currentUserId),
          createdAt: new Date().toISOString(),
        };
        set((state) => ({ expenses: [...state.expenses, created] }));
        // The screen updates first; the sync outbox (if switched on) hears
        // about it afterwards and sends it to the server when it can.
        expenseEvents.emitCreated(created);
        return created.id;
      },

      updateExpense: (id, patch) =>
        set((state) => ({
          expenses: state.expenses.map((e) =>
            e.id === id ? { ...e, ...patch } : e,
          ),
        })),

      removeExpense: (id) =>
        set((state) => ({
          expenses: state.expenses.filter((e) => e.id !== id),
        })),

      markExpensePaid: (id, amount, paidBy) =>
        set((state) => ({
          expenses: state.expenses.map((e) =>
            e.id === id
              ? {
                  ...e,
                  status: "paid",
                  isEstimate: false,
                  amount: amount ?? e.amount,
                  paidBy: paidBy ?? e.paidBy,
                }
              : e,
          ),
        })),

      addSettlement: (settlement) =>
        set((state) => ({
          settlements: [
            ...state.settlements,
            {
              ...settlement,
              id: makeId("st"),
              createdAt: new Date().toISOString(),
            },
          ],
        })),

      removeSettlement: (id) =>
        set((state) => ({
          settlements: state.settlements.filter((s) => s.id !== id),
        })),

      addComment: (targetType, targetId, text) => {
        const trimmed = text.trim();
        const authorId = get().currentUserId;
        if (!trimmed || !authorId) return;
        set((state) => ({
          comments: [
            ...state.comments,
            {
              id: makeId("cm"),
              targetType,
              targetId,
              authorId,
              text: trimmed,
              createdAt: new Date().toISOString(),
              reactions: {},
            },
          ],
        }));
      },

      editComment: (id, text) => {
        const trimmed = text.trim();
        if (!trimmed) return;
        set((state) => ({
          comments: state.comments.map((c) =>
            c.id === id
              ? { ...c, text: trimmed, editedAt: new Date().toISOString() }
              : c,
          ),
        }));
      },

      removeComment: (id) =>
        set((state) => ({
          comments: state.comments.filter((c) => c.id !== id),
        })),

      toggleReaction: (commentId, emoji) => {
        const me = get().currentUserId;
        if (!me) return;
        set((state) => ({
          comments: state.comments.map((comment) => {
            if (comment.id !== commentId) return comment;
            const who = comment.reactions[emoji] ?? [];
            const next = who.includes(me)
              ? who.filter((id) => id !== me)
              : [...who, me];
            const reactions = { ...comment.reactions };
            if (next.length) reactions[emoji] = next;
            else delete reactions[emoji];
            return { ...comment, reactions };
          }),
        }));
      },

      toggleCheck: (itemId, travellerId) => {
        const key = checkKey(itemId, travellerId);
        const state = get();
        const by = travellerId ?? state.currentUserId;
        if (!by) return;
        const checks = { ...state.checks };
        if (checks[key]?.done) delete checks[key];
        else
          checks[key] = {
            done: true,
            by,
            at: new Date().toISOString(),
          };
        set({ checks });
      },

      setPersonalBudget: (travellerId, paise) =>
        set((state) => ({
          budgets: {
            ...state.budgets,
            perPerson: { ...state.budgets.perPerson, [travellerId]: paise },
          },
        })),

      setGroupBudget: (paise) =>
        set((state) => ({ budgets: { ...state.budgets, group: paise } })),

      addMember: (name) => {
        const trimmed = name.trim();
        const state = get();
        if (!trimmed || !canAddMembers(state.roles, state.currentUserId))
          return false;
        const invite: Invite = {
          id: makeId("inv"),
          name: trimmed,
          invitedBy: signedIn(state.currentUserId),
          invitedAt: new Date().toISOString(),
          role: "crew",
        };
        set({ invites: [...state.invites, invite] });
        return true;
      },

      promoteToAdmin: (travellerId) => {
        const state = get();
        const next = makeAdmin(state.roles, state.currentUserId, travellerId);
        if (next === state.roles) return false;
        set({ roles: next });
        return true;
      },

      demoteAdmin: (travellerId) => {
        const state = get();
        const next = removeAdmin(state.roles, state.currentUserId, travellerId);
        if (next === state.roles) return false;
        set({ roles: next });
        return true;
      },

      removeMember: (travellerId) => {
        const state = get();
        const next = removeMember(
          state.roles,
          state.removed,
          state.currentUserId,
          travellerId,
        );
        if (!next) return false;
        set(next);
        return true;
      },

      addBackMember: (travellerId) => {
        const state = get();
        if (
          !canAddBack(
            state.roles,
            state.removed,
            state.currentUserId,
            travellerId,
          )
        )
          return false;
        set({ removed: state.removed.filter((id) => id !== travellerId) });
        return true;
      },

      cancelInvite: (inviteId) => {
        const state = get();
        if (!canAddMembers(state.roles, state.currentUserId)) return false;
        if (!state.invites.some((invite) => invite.id === inviteId))
          return false;
        set({
          invites: state.invites.filter((invite) => invite.id !== inviteId),
        });
        return true;
      },

      // Start over wipes the trip data but keeps you signed in.
      resetToSeed: () => set({ ...seedState(tripSeed) }),
    }),
    {
      name: STORAGE_KEY,
      version: SCHEMA_VERSION,
      storage: createPersistStorage<PersistedTripState>(
        withLocalStorageMigration(activeAdapter, {
          [STORAGE_KEY]: LEGACY_LOCAL_STORAGE_KEY,
        }),
      ),
      partialize: (state) => ({
        expenses: state.expenses,
        settlements: state.settlements,
        comments: state.comments,
        checks: state.checks,
        budgets: state.budgets,
        roles: state.roles,
        invites: state.invites,
        removed: state.removed,
        theme: state.theme,
      }),
      // Saved data from before ADR-0020 still holds a currentUserId. Drop it,
      // so an old save never signs anyone in by itself.
      merge: (persisted, current) => {
        const { currentUserId: _ignored, ...saved } = (persisted ??
          {}) as Partial<TripState>;
        return { ...current, ...saved };
      },
      migrate: (persisted, version) => {
        // Older saved data predates the current shape; start fresh rather than
        // guess. There is nothing here worth a risky migration.
        if (version !== SCHEMA_VERSION)
          return { ...seedState(tripSeed), theme: prefersDark() };
        return persisted as PersistedTripState;
      },
    },
  ),
);

/** Static trip content. It never changes at runtime, so it lives outside the store. */
export const trip = tripSeed;
