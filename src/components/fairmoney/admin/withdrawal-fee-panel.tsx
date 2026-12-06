"use client";
import React from 'react';

import {
  Check,
  Coins,
  Loader2,
  Save,
  Search,
  Trash2,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { formatLongDateTime } from "@/lib/datetime";
import { centsToInput, formatUSD, parseFeeToCents } from "@/lib/money";
import type { FeeApplyScope } from "@/lib/validation";
import type {
  AccountWithdrawalFeeView,
  WithdrawalFeeSettingsView,
} from "@/lib/withdrawal-fee";
import type { AdminAccountOption } from "@/lib/queries";
import {
  removeAccountWithdrawalFeeAction,
  updateAccountWithdrawalFeeAction,
  updateWithdrawalFeeAction,
} from "@/server/actions/admin";

/**
 * Withdrawal fees — global default and per-account overrides.
 *
 * The fee is a flat amount, never a percentage, and it is informational: a
 * withdrawal debits exactly what was requested and the fee is recorded beside
 * it. FUTURE applies to new requests, PENDING rewrites requests still waiting
 * for review, and BOTH does both. Completed and declined withdrawals are never
 * touched by any scope.
 */

const SCOPES: Array<{ id: FeeApplyScope; label: string; hint: string }> = [
  {
    id: "FUTURE",
    label: "Future",
    hint: "New requests get the new fee. Pending requests keep theirs.",
  },
  {
    id: "PENDING",
    label: "Pending",
    hint: "Updates requests already waiting for review. Settled requests are untouched.",
  },
  {
    id: "BOTH",
    label: "Both",
    hint: "Updates pending requests and applies the new fee to future requests.",
  },
];

function scopeSentence(scope: FeeApplyScope): string {
  return SCOPES.find((item) => item.id === scope)?.hint ?? "";
}

export function WithdrawalFeePanel({
  settings,
  accounts,
  query,
  selectedAccount,
  accountFee,
}: {
  settings: WithdrawalFeeSettingsView;
  accounts: AdminAccountOption[];
  query: string;
  selectedAccount: AdminAccountOption | null;
  accountFee: AccountWithdrawalFeeView | null;
}) {
  return (
    <>
      <GlobalFeeCard settings={settings} />
      <AccountFeeCard
        accounts={accounts}
        query={query}
        selectedAccount={selectedAccount}
        accountFee={accountFee}
      />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Global default                                                             */
/* -------------------------------------------------------------------------- */

function GlobalFeeCard({ settings }: { settings: WithdrawalFeeSettingsView }) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(settings.enabled);
  const [amount, setAmount] = useState(centsToInput(settings.feeCents));
  const [reason, setReason] = useState(settings.feeReason);
  const [applyTo, setApplyTo] = useState<FeeApplyScope>("FUTURE");
  const [busy, setBusy] = useState(false);

  const feeCents = parseFeeToCents(amount);
  const reasonTooShort = enabled && (feeCents ?? 0) > 0 && reason.trim().length < 3;
  const valid = feeCents !== null && !reasonTooShort && !busy;
  const dirty =
    enabled !== settings.enabled ||
    feeCents !== settings.feeCents ||
    reason.trim() !== settings.feeReason.trim() ||
    applyTo !== "FUTURE";

  async function save() {
    if (!valid || feeCents === null) {
      toast.error(
        reasonTooShort
          ? "Add a short reason customers will see for this fee."
          : "Enter a fee amount of $0.00 or more.",
      );
      return;
    }

    setBusy(true);
    const result = await updateWithdrawalFeeAction({
      enabled,
      feeCents,
      feeReason: reason,
      applyTo,
    });
    setBusy(false);

    if (result.ok) {
      toast.success(result.message);
      setApplyTo("FUTURE");
      setReason((current) => current.trim());
      router.refresh();
    } else {
      toast.error(result.message);
    }
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-white/8 bg-[#0e1a16]">
      <div className="flex flex-wrap items-center gap-3 border-b border-white/8 px-5 py-3.5">
        <h2 className="flex items-center gap-2 font-display text-sm font-semibold">
          <Coins className="h-4 w-4 text-fm-lime" />
          Default withdrawal fee
        </h2>
        <span className="ml-auto rounded-full border border-white/10 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-white/45">
          global · fallback for accounts without a custom fee
        </span>
      </div>

      <div className="grid gap-6 px-5 py-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="space-y-4">
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            onClick={() => setEnabled((value) => !value)}
            className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
              enabled
                ? "border-fm-lime/40 bg-fm-lime/10"
                : "border-white/10 bg-white/5"
            }`}
          >
            <span
              className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
                enabled ? "bg-fm-lime" : "bg-white/15"
              }`}
            >
              <span
                className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
                  enabled ? "translate-x-4" : "translate-x-0.5"
                }`}
              />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-medium text-white">
                {enabled ? "Fees enabled" : "Fees disabled"}
              </span>
              <span className="block text-[11px] text-white/45">
                {enabled
                  ? "Accounts without a custom fee are charged the amount below."
                  : "No withdrawal fee is charged to accounts without a custom fee."}
              </span>
            </span>
          </button>

          <div className="rounded-xl border border-white/8 bg-white/[0.03] px-4 py-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/40">
              Current default
            </p>
            <p className="fm-numeric mt-2 font-display text-[22px] font-semibold leading-none text-white/85">
              {settings.enabled && settings.feeCents > 0
                ? formatUSD(settings.feeCents)
                : "No fee"}
            </p>
            <p className="mt-2 text-[11.5px] leading-relaxed text-white/45">
              {settings.enabled && settings.feeCents > 0
                ? settings.feeReason || "No reason recorded."
                : "The global fee is currently off."}
            </p>
            {settings.updatedAt ? (
              <p className="mt-3 border-t border-white/8 pt-2.5 text-[11px] leading-relaxed text-white/40">
                Last updated {formatLongDateTime(settings.updatedAt)}
                {settings.updatedByUsername
                  ? ` by @${settings.updatedByUsername.replace(/^@+/, "")}`
                  : ""}
                .
              </p>
            ) : null}
          </div>
        </div>

        <div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/40">
                Fee amount (USD)
              </span>
              <input
                inputMode="decimal"
                value={amount}
                onChange={(event) =>
                  setAmount(event.target.value.replace(/[^\d.]/g, "").slice(0, 12))
                }
                placeholder="500.00"
                disabled={!enabled}
                className="fm-numeric mt-2 w-full rounded-xl border border-white/10 bg-white/5 px-3.5 py-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-fm-lime/50 disabled:opacity-40"
              />
            </label>

            <label className="block">
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/40">
                Fee reason
              </span>
              <input
                value={reason}
                onChange={(event) => setReason(event.target.value.slice(0, 120))}
                placeholder="Withdrawal processing fee"
                disabled={!enabled}
                className="mt-2 w-full rounded-xl border border-white/10 bg-white/5 px-3.5 py-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-fm-lime/50 disabled:opacity-40"
              />
              <span className="mt-1.5 block font-mono text-[10.5px] text-white/35">
                shown to the customer with the request
              </span>
            </label>
          </div>

          <div className="mt-5">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/40">
              Apply changes to
            </span>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {SCOPES.map((scope) => {
                const active = scope.id === applyTo;
                return (
                  <button
                    key={scope.id}
                    type="button"
                    onClick={() => setApplyTo(scope.id)}
                    aria-pressed={active}
                    className={`rounded-xl px-3 py-2.5 text-left font-mono text-[10.5px] uppercase tracking-[0.1em] transition-colors ${
                      active
                        ? "bg-fm-lime text-fm-ink"
                        : "border border-white/10 text-white/60 hover:bg-white/8"
                    }`}
                  >
                    {scope.label}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[11.5px] leading-relaxed text-white/45">{scopeSentence(applyTo)}</p>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={save}
              disabled={!valid || (!dirty && Boolean(settings))}
              className="inline-flex items-center gap-2 rounded-full bg-fm-lime px-4 py-2.5 font-display text-[12.5px] font-semibold text-fm-ink transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Save default fee
            </button>
            <span className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-white/35">
              {feeCents === null
                ? "invalid amount"
                : reasonTooShort
                  ? "reason required"
                  : dirty
                    ? "unsaved changes"
                    : "no changes to save"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Per-account override                                                       */
/* -------------------------------------------------------------------------- */

function accountHref(id: string, query: string): string {
  const params = new URLSearchParams({ tab: "withdrawals", account: id });
  const term = query.trim();
  if (term) params.set("q", term);
  return `/admin?${params.toString()}`;
}

function AccountFeeCard({
  accounts,
  query,
  selectedAccount,
  accountFee,
}: {
  accounts: AdminAccountOption[];
  query: string;
  selectedAccount: AdminAccountOption | null;
  accountFee: AccountWithdrawalFeeView | null;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-white/8 bg-[#0e1a16]">
      <div className="flex flex-wrap items-center gap-3 border-b border-white/8 px-5 py-3.5">
        <h2 className="flex items-center gap-2 font-display text-sm font-semibold">
          <UserRound className="h-4 w-4 text-amber-300" />
          Per-account withdrawal fee
        </h2>
        <span className="ml-auto rounded-full border border-white/10 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-white/45">
          override · replaces that account&apos;s fee
        </span>
      </div>

      <div className="grid gap-6 px-5 py-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        {/* Search + current state */}
        <div>
          <form action="/admin" className="flex items-center gap-2">
            <input type="hidden" name="tab" value="withdrawals" />
            {selectedAccount ? <input type="hidden" name="account" value={selectedAccount.id} /> : null}
            <label className="flex flex-1 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5">
              <Search className="h-3.5 w-3.5 shrink-0 text-white/35" />
              <input
                name="q"
                defaultValue={query}
                placeholder="Search handle, name or email"
                className="w-full bg-transparent font-mono text-[11.5px] text-white outline-none placeholder:text-white/30"
              />
            </label>
            <button
              type="submit"
              className="rounded-xl border border-white/12 px-3.5 py-2.5 font-display text-[12.5px] font-semibold text-white/85 transition-colors hover:bg-white/8"
            >
              Search
            </button>
          </form>

          <ul className="mt-3 space-y-1.5">
            {accounts.map((account) => {
              const active = account.id === selectedAccount?.id;
              return (
                <li key={account.id}>
                  <Link
                    href={accountHref(account.id, query)}
                    className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 transition-colors ${
                      active
                        ? "border-fm-lime/40 bg-fm-lime/10"
                        : "border-white/8 hover:bg-white/[0.04]"
                    }`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-medium text-white">
                        {account.displayName}
                        {account.isAdmin ? (
                          <span className="ml-2 font-mono text-[9px] uppercase tracking-[0.1em] text-fm-lime">
                            admin
                          </span>
                        ) : null}
                      </span>
                      <span className="fm-numeric block truncate font-mono text-[10.5px] text-white/45">
                        @{account.username} · {account.email}
                      </span>
                    </span>
                    {active ? <Check className="h-3.5 w-3.5 shrink-0 text-fm-lime" /> : null}
                  </Link>
                </li>
              );
            })}
            {accounts.length === 0 ? (
              <li className="rounded-xl border border-white/8 px-3.5 py-3 text-[12px] text-white/45">
                No accounts match that search.
              </li>
            ) : null}
          </ul>

          <div className="mt-4 rounded-2xl border border-white/8 bg-white/[0.03] px-5 py-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/40">
              {selectedAccount ? `Effective fee for @${selectedAccount.username}` : "Selected account"}
            </p>

            {!selectedAccount ? (
              <p className="mt-3 text-[12.5px] leading-relaxed text-white/50">
                Search for an account and pick it to see and change its fee. Nothing is changed
                until you save.
              </p>
            ) : accountFee ? (
              <>
                <p className="fm-numeric mt-2.5 font-display text-[26px] font-semibold leading-none text-white">
                  {accountFee.feeCents > 0 ? formatUSD(accountFee.feeCents) : "No fee"}
                </p>
                <p className="mt-2 text-[11.5px] leading-relaxed text-white/45">
                  {accountFee.isCustom
                    ? "This account has its own fee, which replaces the global default."
                    : accountFee.defaultFeeCents !== null
                      ? `No custom fee — this account uses the global default of ${formatUSD(
                          accountFee.defaultFeeCents,
                        )}.`
                      : "No custom fee — this account uses the global default fee."}
                </p>
                {accountFee.feeCents > 0 ? (
                  <p className="mt-2 text-[12.5px] leading-relaxed text-white/55">
                    {accountFee.feeReason || "No reason recorded for this fee."}
                  </p>
                ) : null}
                <p className="mt-4 border-t border-white/8 pt-3 text-[11.5px] leading-relaxed text-white/40">
                  {accountFee.updatedAt ? (
                    <>
                      Last updated {formatLongDateTime(accountFee.updatedAt)}
                      {accountFee.updatedByUsername
                        ? ` by @${accountFee.updatedByUsername.replace(/^@+/, "")}`
                        : ""}
                      .
                    </>
                  ) : (
                    "No update has been recorded for this account yet."
                  )}
                  {accountFee.pendingCount !== null
                    ? ` ${accountFee.pendingCount} pending request${
                        accountFee.pendingCount === 1 ? "" : "s"
                      } currently carry this fee.`
                    : ""}
                </p>
              </>
            ) : (
              <p className="mt-3 rounded-xl border border-amber-300/25 bg-amber-300/10 px-4 py-3 text-[12px] leading-relaxed text-amber-100">
                This account&apos;s fee could not be read. Nothing has been changed.
              </p>
            )}

            <p className="mt-3 text-[11.5px] leading-relaxed text-white/35">
              Only this account is affected. Completed and declined withdrawals never change, and
              the fee is never debited from a wallet — a declined request refunds exactly the
              requested amount.
            </p>
          </div>
        </div>

        {/* Editor */}
        <div>
          {selectedAccount ? (
            <AccountFeeEditor
              key={selectedAccount.id}
              accountId={selectedAccount.id}
              accountFee={accountFee}
            />
          ) : (
            <div className="flex h-full items-center rounded-2xl border border-dashed border-white/10 px-5 py-6 text-[12.5px] leading-relaxed text-white/40">
              Pick an account to edit its fee. Future replaces that account&apos;s custom fee,
              Pending updates only its pending requests, and Both does both.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function AccountFeeEditor({
  accountId,
  accountFee,
}: {
  accountId: string;
  accountFee: AccountWithdrawalFeeView | null;
}) {
  const router = useRouter();
  const [amount, setAmount] = useState(accountFee ? centsToInput(accountFee.feeCents) : "0.00");
  const [reason, setReason] = useState(accountFee?.feeReason ?? "");
  const [applyTo, setApplyTo] = useState<FeeApplyScope>("FUTURE");
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);

  const feeCents = parseFeeToCents(amount);
  const reasonTooShort = (feeCents ?? 0) > 0 && reason.trim().length < 3;
  const valid = feeCents !== null && !reasonTooShort && busy === null;

  const baseline = accountFee
    ? { feeCents: accountFee.feeCents, reason: accountFee.feeReason }
    : null;
  const dirty =
    !baseline ||
    feeCents !== baseline.feeCents ||
    reason.trim() !== baseline.reason.trim() ||
    applyTo !== "FUTURE";

  async function save() {
    if (!valid || feeCents === null) {
      toast.error(
        reasonTooShort
          ? "Add a short reason customers will see for this fee."
          : "Enter a fee amount of $0.00 or more.",
      );
      return;
    }

    setBusy("save");
    const result = await updateAccountWithdrawalFeeAction({
      userId: accountId,
      feeCents,
      feeReason: reason,
      applyTo,
    });
    setBusy(null);

    if (result.ok) {
      toast.success(result.message);
      setApplyTo("FUTURE");
      setReason((current) => current.trim());
      router.refresh();
    } else {
      toast.error(result.message);
    }
  }

  async function remove() {
    setBusy("remove");
    const result = await removeAccountWithdrawalFeeAction(accountId);
    setBusy(null);

    if (result.ok) {
      toast.success(result.message);
      router.refresh();
    } else {
      toast.error(result.message);
    }
  }

  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/40">
            Fee amount (USD)
          </span>
          <input
            inputMode="decimal"
            value={amount}
            onChange={(event) =>
              setAmount(event.target.value.replace(/[^\d.]/g, "").slice(0, 12))
            }
            placeholder="500.00"
            className="fm-numeric mt-2 w-full rounded-xl border border-white/10 bg-white/5 px-3.5 py-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-fm-lime/50"
          />
          <span className="mt-1.5 block font-mono text-[10.5px] text-white/35">
            {feeCents === null ? "Enter an amount" : `= ${feeCents.toLocaleString("en-US")} cents`}
          </span>
        </label>

        <label className="block">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/40">
            Fee reason
          </span>
          <input
            value={reason}
            onChange={(event) => setReason(event.target.value.slice(0, 120))}
            placeholder="Withdrawal processing fee"
            className="mt-2 w-full rounded-xl border border-white/10 bg-white/5 px-3.5 py-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-fm-lime/50"
          />
          <span className="mt-1.5 block font-mono text-[10.5px] text-white/35">
            shown to the customer with the request
          </span>
        </label>
      </div>

      <div className="mt-5">
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/40">
          Apply changes to
        </span>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {SCOPES.map((scope) => {
            const active = scope.id === applyTo;
            return (
              <button
                key={scope.id}
                type="button"
                onClick={() => setApplyTo(scope.id)}
                aria-pressed={active}
                className={`rounded-xl px-3 py-2.5 text-left font-mono text-[10.5px] uppercase tracking-[0.1em] transition-colors ${
                  active
                    ? "bg-fm-lime text-fm-ink"
                    : "border border-white/10 text-white/60 hover:bg-white/8"
                }`}
              >
                {scope.label}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[11.5px] leading-relaxed text-white/45">{scopeSentence(applyTo)}</p>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={save}
          disabled={!valid || (!dirty && Boolean(baseline))}
          className="inline-flex items-center gap-2 rounded-full bg-fm-lime px-4 py-2.5 font-display text-[12.5px] font-semibold text-fm-ink transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
        >
          {busy === "save" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          Save changes
        </button>

        {accountFee?.isCustom ? (
          <button
            type="button"
            onClick={remove}
            disabled={busy !== null}
            className="inline-flex items-center gap-2 rounded-full border border-red-400/30 px-4 py-2.5 font-display text-[12.5px] font-semibold text-red-300 transition-colors hover:bg-red-400/10 disabled:opacity-40"
          >
            {busy === "remove" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
            Remove custom fee
          </button>
        ) : null}

        <span className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-white/35">
          {feeCents === null
            ? "invalid amount"
            : reasonTooShort
              ? "reason required"
              : !baseline
                ? "saves the first fee"
                : dirty
                  ? "unsaved changes"
                  : "no changes to save"}
        </span>
      </div>
    </div>
  );
}
