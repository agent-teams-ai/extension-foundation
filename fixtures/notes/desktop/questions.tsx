import { answersOf, type PluginClient } from "@extension-foundation/host/client";
import type { Question } from "@extension-foundation/host";
import { useEffect, useRef, useState } from "react";

export function QuestionActions({ client, question, report }: { readonly client: PluginClient; readonly question: Question; readonly report: (message: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [everyone, setEveryone] = useState(false);
  return <>{question.for === "managers" ? <label><input type="checkbox" checked={everyone} disabled={busy} onChange={event => setEveryone(event.currentTarget.checked)} />Apply this decision to everyone</label> : null}{answersOf(question).map(answer => <button key={answer} disabled={busy || (question.for === "managers" && !everyone && answer !== "closed")} onClick={() => {
    setBusy(true);
    void client.do.answer({ question: { id: question.id, revision: question.revision }, answer,
      ...(everyone && question.for === "managers" && answer !== "closed" ? { wider: { everyone: true } } : {}),
    }).catch(() => { setBusy(false); report("This decision may already have been made. Read the current questions."); });
  }}>{answer === "always" ? "Always allow " + question.target : answer === "no" ? "Refuse " + question.target : answer === "closed" ? "Close question" : answer + " " + question.target}</button>)}</>;
}
export function ImportantQuestion({ client, question, report }: { readonly client: PluginClient; readonly question: Question; readonly report: (message: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { const before = document.activeElement; dialog.current?.showModal(); return () => {
    dialog.current?.close(); if (before instanceof HTMLElement && before.isConnected) before.focus();
  }; }, []);
  return <dialog ref={dialog} aria-label="Important permission decision" onCancel={event => event.preventDefault()}><h2>{question.target}</h2><p>{question.caller.plugin} requests {question.effect}</p><QuestionActions client={client} question={question} report={report} /></dialog>;
}
