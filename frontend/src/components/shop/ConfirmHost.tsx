import { useEffect, useState } from "react";
import { ConfirmDialog } from "@/components/account/ConfirmDialog";
import { answerQuestions, type Question } from "@/lib/confirm";

interface Asked extends Question {
  answer: (isYes: boolean) => void;
}

/** Shows the question any part of the shop asks, one at a time. */
export function ConfirmHost() {
  const [asked, setAsked] = useState<Asked | null>(null);

  useEffect(() => answerQuestions((question) => new Promise((answer) => {
    setAsked((open) => {
      open?.answer(false);
      return { ...question, answer };
    });
  })), []);

  if (!asked) return null;
  const close = (isYes: boolean) => {
    asked.answer(isYes);
    setAsked(null);
  };
  return <ConfirmDialog title={asked.title} text={asked.text} confirm={asked.confirm} cancel={asked.cancel} onConfirm={() => close(true)} onClose={() => close(false)} />;
}
