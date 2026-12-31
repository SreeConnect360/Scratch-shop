import type { ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { DIALOG, PRIMARY, SECONDARY } from "./styles";

interface ConfirmDialogProps {
  title: string;
  text: string;
  confirm: string;
  cancel?: string;
  isBusy?: boolean;
  isBlocked?: boolean;
  onConfirm: () => void;
  onClose: () => void;
  children?: ReactNode;
}

export function ConfirmDialog({ title, text, confirm, cancel = "Keep it", isBusy, isBlocked, onConfirm, onClose, children }: ConfirmDialogProps) {
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && !isBusy && onClose()}>
      <DialogContent className={DIALOG}>
        <div>
          <DialogTitle className="font-serif text-xl">{title}</DialogTitle>
          <DialogDescription className="mt-2 text-sm leading-relaxed">{text}</DialogDescription>
        </div>
        {children}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onClose} disabled={isBusy} className={SECONDARY}>{cancel}</button>
          <button type="button" onClick={onConfirm} disabled={isBusy || isBlocked} className={cn(PRIMARY, "bg-rose-600 text-white")}>{confirm}</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
