"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, Bot, Copy, Send, Sparkles, User } from "lucide-react";
import {
  askBusinessAssistant,
  SUGGESTED_QUESTIONS,
  type AssistantResponse,
} from "@/lib/assistantEngine";
import { useToast } from "./Toast";

interface Message {
  id: number;
  role: "user" | "assistant";
  text?: string;
  response?: AssistantResponse;
}

export function BusinessAssistant() {
  const { showToast } = useToast();
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);

  const submitQuestion = (raw: string) => {
    const q = raw.trim();
    if (!q || loading) return;
    const nowId = Date.now();
    setMessages((prev) => [...prev, { id: nowId, role: "user", text: q }]);
    setInput("");
    setLoading(true);
    window.setTimeout(() => {
      const response = askBusinessAssistant(q);
      setMessages((prev) => [...prev, { id: nowId + 1, role: "assistant", response }]);
      setLoading(false);
    }, 180);
  };

  const copyResponse = async (res: AssistantResponse) => {
    const text = [
      `Answer: ${res.answer}`,
      "",
      "Supporting evidence:",
      ...res.evidence.map((e) => `- ${e}`),
      "",
      `Business interpretation: ${res.interpretation}`,
      "",
      "Limitations:",
      ...res.limitations.map((l) => `- ${l}`),
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      showToast("Assistant response copied");
    } catch {
      showToast("Clipboard unavailable");
    }
  };

  return (
    <section className="pearl-surface rounded-[20px] p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#20BDD6]/14 text-[#0D8FA6]">
              <Bot className="h-4 w-4" />
            </span>
            <h2 className="text-[16px] font-semibold tracking-tight text-[var(--text-primary)]">
              Business Intelligence Assistant
            </h2>
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Ask plain-English questions grounded directly in verified project data — zero fabricated figures.
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-[#54B78A]/30 bg-[#54B78A]/12 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#217450]">
          <Sparkles className="h-3 w-3" />
          Grounded local engine
        </span>
      </div>

      {/* Suggested Questions */}
      <div className="mt-4 flex flex-wrap gap-1.5">
        {SUGGESTED_QUESTIONS.map((sq) => (
          <button
            key={sq}
            type="button"
            onClick={() => submitQuestion(sq)}
            className="glass-btn rounded-full border border-[#20232B]/10 bg-white/65 px-3 py-1 text-[11px] font-medium text-[#303744] transition hover:bg-white"
          >
            {sq}
          </button>
        ))}
      </div>

      {/* Conversation History */}
      {messages.length > 0 && (
        <div className="mt-4 max-h-[420px] space-y-3 overflow-y-auto rounded-2xl border border-[#20232B]/[0.07] bg-white/45 p-4">
          {messages.map((m) =>
            m.role === "user" ? (
              <div key={m.id} className="flex justify-end">
                <div className="inline-flex max-w-[85%] items-start gap-2 rounded-2xl bg-[#1F232C] px-3.5 py-2.5 text-xs text-white">
                  <User className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-75" />
                  <span>{m.text}</span>
                </div>
              </div>
            ) : (
              m.response && (
                <div
                  key={m.id}
                  className="rounded-2xl border border-white/90 bg-white/85 p-4 text-xs shadow-sm space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[13.5px] font-medium leading-relaxed text-[#20232B]">
                      {m.response.answer}
                    </p>
                    <button
                      type="button"
                      onClick={() => copyResponse(m.response!)}
                      aria-label="Copy response"
                      title="Copy response"
                      className="shrink-0 rounded-lg border border-[#20232B]/10 bg-white p-1.5 text-[#5C6472] hover:text-[#20232B]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div>
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#596273]">
                      Supporting evidence
                    </span>
                    <ul className="mt-1 space-y-1 text-[#3F4756]">
                      {m.response.evidence.map((ev) => (
                        <li key={ev}>• {ev}</li>
                      ))}
                    </ul>
                  </div>

                  <p className="text-[#303744]">
                    <strong className="font-semibold text-[#20232B]">Business interpretation: </strong>
                    {m.response.interpretation}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#20232B]/8 pt-2 text-[10.5px] text-[#64748B]">
                    <span>Source: {m.response.sourceLabel}</span>
                    {m.response.link && (
                      <Link
                        href={m.response.link.href}
                        className="inline-flex items-center gap-1 font-semibold text-[#2B5ED7] hover:underline"
                      >
                        {m.response.link.label}
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    )}
                  </div>
                </div>
              )
            )
          )}
          {loading && (
            <div className="h-12 w-48 rounded-2xl skeleton-glass" aria-label="Preparing answer" />
          )}
        </div>
      )}

      {/* Ask Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitQuestion(input);
        }}
        className="mt-4 flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about sales, repeat buyers, forecast, inventory, or model accuracy..."
          aria-label="Ask the Business Intelligence Assistant"
          className="liquid-glass-subtle flex-1 rounded-xl px-3.5 py-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
        />
        <button
          type="submit"
          disabled={!input.trim() || loading}
          aria-label="Send question"
          className="glass-btn inline-flex items-center gap-1.5 rounded-xl bg-[#1F232C] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#313745] disabled:opacity-40"
        >
          <Send className="h-3.5 w-3.5" />
          Ask
        </button>
      </form>
    </section>
  );
}
