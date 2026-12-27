import { useState } from "react";
import { MessageCircleCode, X } from "@/components/icons";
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
        
        {isOpen ? (
          <X className="w-6 h-6 text-accent" />
        ) : (
          <MessageCircleCode className="w-6 h-6 text-accent" />
        )}
      </button>

      {/* Floating Chat Assistant Panel */}
      <AssistantWindow isOpen={isOpen} onClose={() => setIsOpen(false)} />
    </>
  );
}
