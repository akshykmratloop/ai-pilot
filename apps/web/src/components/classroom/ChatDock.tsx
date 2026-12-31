"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { ChatDockProps } from "./types";
import { TextField, cx } from "@/components/ui";
import { useStrings } from "@/lib/i18n";
import { SendIcon } from "./classroomIcons";

export function ChatDock({
  messages,
  disabled,
  isBusy,
  interim,
  onSend,
  className,
}: ChatDockProps) {
  const copy = useStrings().classroom;
  const [input, setInput] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, interim, isBusy]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = input.trim();
    if (trimmed.length >= 2 && trimmed.length <= 1000 && !disabled && !isBusy) {
      onSend(trimmed);
      setInput("");
      inputRef.current?.focus();
    }
  }

  const isInputValid = input.trim().length >= 2 && input.trim().length <= 1000;
  const showEmpty = messages.length === 0 && !disabled && !interim;

  return (
    <div className={cx("flex flex-col h-full min-h-0 bg-surface", className)}>
      <div
        ref={listRef}
        role="log"
        aria-live="polite"
        aria-label={copy.chatLogLabel}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-4 p-4 flex flex-col"
      >
        {showEmpty && (
          <div className="flex items-center justify-center h-full text-center text-text-dim">
            <p className="text-sm max-w-xs">{copy.chatEmpty}</p>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={cx(
              "flex gap-2 max-w-xs",
              msg.role === "student" ? "ml-auto items-end" : "items-start",
            )}
          >
            <div
              className={cx(
                "px-4 py-3 rounded-xl text-sm break-words",
                msg.role === "student"
                  ? "bg-brand text-brand-contrast rounded-br-none"
                  : "bg-surface-2 text-text rounded-bl-none",
              )}
            >
              {msg.text}
            </div>
          </div>
        ))}

        {interim && (
          <div className="flex gap-2 max-w-xs">
            <div className="px-4 py-3 rounded-xl bg-surface-2 text-text-dim text-sm italic rounded-bl-none">
              {interim}
            </div>
          </div>
        )}

        {isBusy && (
          <div className="flex gap-2 max-w-xs">
            <div className="px-4 py-3 rounded-xl bg-surface-2 text-text-dim text-sm rounded-bl-none">
              <div className="flex gap-1">
                {[0, 120, 240].map((delay) => (
                  <span
                    key={delay}
                    className="size-2 rounded-full bg-text-dim/60 animate-bounce"
                    style={{ animationDelay: `${delay}ms` }}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} noValidate className="border-t border-border p-4 flex gap-2">
        <TextField
          ref={inputRef}
          label={copy.messageLabel}
          hideLabel
          placeholder={copy.chatPlaceholder}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={disabled}
          className="flex-1"
          maxLength={1000}
        />
        <button
          type="submit"
          disabled={!isInputValid || disabled || isBusy}
          className={cx(
            "shrink-0 inline-flex items-center justify-center w-11 h-11 rounded-pill",
            "transition-colors duration-150",
            isInputValid && !disabled && !isBusy
              ? "bg-brand text-brand-contrast hover:opacity-90"
              : "bg-surface-2 text-text-dim opacity-60 cursor-not-allowed",
          )}
          aria-label={copy.sendMessage}
        >
          <SendIcon className="w-5 h-5" />
        </button>
      </form>
    </div>
  );
}
