import { useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "@/components/icons";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { saveReview, type MyPurchase, type MyReview } from "@/lib/my-orders";
import { PhotoPicker } from "./PhotoPicker";
import { StarPicker } from "./StarPicker";
import { DIALOG, FIELD, PRIMARY } from "./styles";

const MAX_COMMENT = 1000;

interface ReviewDialogProps {
  purchase: MyPurchase;
  /** Stars already tapped before the dialog opened. */
  startWith?: number;
  onClose: () => void;
  onSaved: (review: MyReview) => void;
}

export function ReviewDialog({ purchase, startWith, onClose, onSaved }: ReviewDialogProps) {
  const { review } = purchase;
  const [rating, setRating] = useState(startWith ?? review?.rating ?? 0);
  const [comment, setComment] = useState(review?.comment ?? "");
  const [photos, setPhotos] = useState(review?.photos ?? []);
  const [isSaving, setIsSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (rating === 0) {
      setProblem("Tap a star to give your rating.");
      return;
    }
    setIsSaving(true);
    try {
      const saved = await saveReview({ productId: purchase.productId, rating, comment: comment.trim(), photos });
      toast.success(review ? "Your review is updated." : "Thank you for your review.");
      onSaved(saved);
      onClose();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Your review could not be saved. Please try again.");
      setIsSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && !isSaving && onClose()}>
      <DialogContent className={DIALOG}>
        <div className="flex items-center gap-4 pr-6">
          {purchase.image && <img src={purchase.image} alt="" className="h-20 w-16 shrink-0 rounded-xl object-cover" />}
          <div className="min-w-0">
            <DialogTitle className="font-serif text-xl">{review ? "Change your review" : "How is it?"}</DialogTitle>
            <DialogDescription className="mt-1 line-clamp-2 text-sm">{purchase.name}</DialogDescription>
          </div>
        </div>
        <form onSubmit={submit} className="space-y-5">
          <StarPicker value={rating} onChange={setRating} label="Your rating" />
          <label className="block space-y-2">
            <span className="text-sm font-semibold text-foreground">Your review <span className="font-normal text-muted-foreground">(optional)</span></span>
            <textarea rows={4} maxLength={MAX_COMMENT} value={comment} onChange={(event) => setComment(event.target.value)} placeholder="How does it fit? How does the fabric feel?" className={FIELD} />
          </label>
          <PhotoPicker photos={photos} onChange={setPhotos} />
          {problem && <p role="alert" className="text-sm text-rose-500">{problem}</p>}
          <button type="submit" disabled={isSaving} className={`${PRIMARY} w-full`}>
            {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
            {isSaving ? "Saving" : review ? "Save changes" : "Post review"}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
