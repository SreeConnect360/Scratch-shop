/** What the assistant asks before a change that loses something or alters the account. A misread sentence must not do it. */
const QUESTIONS: Record<string, string> = {
  CLEAR_CART: "This empties your bag. Reply yes to go ahead.",
  REMOVE_PRODUCTS_BY_GENDER: "This takes those pieces out of your bag. Reply yes to go ahead.",
  DELETE_ADDRESS: "This deletes the saved address. Reply yes to go ahead.",
  UPDATE_PROFILE: "This changes your account details. Reply yes to go ahead.",
  UPDATE_NAME: "This changes the name on your account. Reply yes to go ahead.",
  UPDATE_EMAIL: "This changes the email on your account. Reply yes to go ahead.",
  UPDATE_PHONE: "This changes the phone number on your account. Reply yes to go ahead.",
};

export const getConfirmation = ({ intent }: { intent: string }): string | null =>
  Object.hasOwn(QUESTIONS, intent) ? QUESTIONS[intent] : null;

export const isYes = (reply: string): boolean => /^\s*(yes|yes please|ok|okay|sure|go ahead)[\s.!]*$/i.test(reply);
