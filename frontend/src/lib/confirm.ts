export interface Question {
  title: string;
  text: string;
  confirm: string;
  /** "Keep it" when it is left out. */
  cancel?: string;
}

type Asker = (question: Question) => Promise<boolean>;
let ask: Asker | null = null;

/** The shop's frame answers questions while it is on the page. */
export function answerQuestions(asker: Asker): () => void {
  ask = asker;
  return () => {
    if (ask === asker) ask = null;
  };
}

/** True when the shopper agrees. Without the frame there is nobody to ask, so nothing is removed by accident. */
export const confirmAction = (question: Question): Promise<boolean> => (ask ? ask(question) : Promise.resolve(false));

export const confirmWishlistRemoval = (name: string): Promise<boolean> =>
  confirmAction({ title: "Remove from your wishlist?", text: `${name} will no longer be saved in your wishlist.`, confirm: "Remove" });

export const confirmSignOut = (): Promise<boolean> =>
  confirmAction({ title: "Sign out?", text: "Your bag, wishlist and orders stay in your account.", confirm: "Sign out", cancel: "Stay" });

export const confirmClearNotifications = (): Promise<boolean> =>
  confirmAction({ title: "Clear all notifications?", text: "They are removed here and in the app. Your orders are not changed.", confirm: "Clear all", cancel: "Keep them" });

export const confirmBagRemoval = (name: string): Promise<boolean> =>
  confirmAction({ title: "Remove from your bag?", text: `${name} will be taken out of your bag.`, confirm: "Remove" });
