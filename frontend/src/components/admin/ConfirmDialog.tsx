import {
  AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ActionButton } from "./fulfillment/shared";

interface ConfirmDialogProps {
  title: string;
  description: string;
  confirmLabel: string;
  isBusy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({ title, description, confirmLabel, isBusy = false, onConfirm, onCancel }: ConfirmDialogProps) {
  return (
    <AlertDialog open onOpenChange={(isOpen) => !isOpen && !isBusy && onCancel()}>
      <AlertDialogContent className="border-border-subtle bg-background text-foreground">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-serif text-xl font-normal">{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2">
          <ActionButton onClick={onCancel} disabled={isBusy}>Cancel</ActionButton>
          <ActionButton variant="danger" onClick={onConfirm} isBusy={isBusy}>{confirmLabel}</ActionButton>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
