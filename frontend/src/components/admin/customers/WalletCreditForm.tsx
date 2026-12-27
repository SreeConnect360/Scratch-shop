import { useState, type FormEvent } from "react";
import { AdminField, FIELD_CLASS } from "../AdminField";
import { formatRupees } from "../fulfillment/fulfillment-view";
import { ActionButton, useAction } from "../fulfillment/shared";

interface WalletCreditFormProps {
  customerId: string;
  balance: number;
  addWalletCredit: (userId: string, amount: number, message?: string) => Promise<void>;
}

const MAX_CREDIT = 100_000;

export function WalletCreditForm({ customerId, balance, addWalletCredit }: WalletCreditFormProps) {
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");
  const { busy, run } = useAction();

  const value = Number(amount);
  const isValid = value > 0 && value <= MAX_CREDIT && Math.round(value * 100) === value * 100;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!isValid) return;
    const isSaved = await run("credit", () => addWalletCredit(customerId, value, message), () => `${formatRupees(value)} added to the wallet.`);
    if (!isSaved) return;
    setAmount("");
    setMessage("");
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <p className="text-sm text-muted-foreground">Wallet now: <span className="font-serif text-2xl text-foreground tabular-nums">{formatRupees(balance)}</span></p>
      <div className="grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
        <AdminField label="Add money (₹)" error={amount && !isValid ? `Enter up to ${formatRupees(MAX_CREDIT)}` : undefined}>
          <input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value.trim())} aria-invalid={Boolean(amount) && !isValid} className={FIELD_CLASS} />
        </AdminField>
        <AdminField label="Message to the customer (optional)">
          <input value={message} maxLength={200} onChange={(event) => setMessage(event.target.value)} placeholder="Sorry for the late delivery" className={FIELD_CLASS} />
        </AdminField>
      </div>
      <ActionButton type="submit" variant="accent" isBusy={busy === "credit"} disabled={!isValid}>
        {isValid ? `Add ${formatRupees(value)}` : "Add money"}
      </ActionButton>
    </form>
  );
}
