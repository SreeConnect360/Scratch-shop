import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import { MessageCircleCode, X } from "@/components/icons";
import { presence } from "@/lib/motion";
import AssistantWindow from "./AssistantWindow";
import "./assistant.css";

export default function AssistantLauncher({ isRaised = false }: { isRaised?: boolean }) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      {/* Floating Perfect Circle Launcher */}
      <button
        type="button"
        aria-label={isOpen ? "Close the shopping assistant" : "Open the shopping assistant"}
        aria-expanded={isOpen}
        className={`ai-assistant-launcher ${isRaised ? "is-raised" : ""}`}
        onClick={() => setIsOpen(!isOpen)}
        title="Shopping assistant"
      >
        <div className="ai-assistant-pulse" />
        
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={String(isOpen)} {...presence.swap} className="flex text-accent">
            {isOpen ? <X className="h-6 w-6" /> : <MessageCircleCode className="h-6 w-6" />}
          </motion.span>
        </AnimatePresence>
      </button>

      {/* Floating Chat Assistant Panel */}
      <AssistantWindow isOpen={isOpen} onClose={() => setIsOpen(false)} />
    </>
  );
}
