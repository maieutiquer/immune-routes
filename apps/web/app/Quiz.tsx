import type { Entry } from "@repo/knowledge-base";
import { ArrowRight, RotateCcw, Trophy } from "lucide-react";
import {
  type ReactNode,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useFetcher } from "react-router";

import { Button } from "@/components/ui/button";

import { answers, linkedPrompt, quizText, type Study } from "./journey";
import type { Attempt } from "./progress";
import type { gradeQuiz } from "./quiz.server";
import { Review } from "./Studies";
import type { useUsage } from "./Usage";

type Grade = ReturnType<typeof gradeQuiz> | { correct: null; text: string };

type Solved = {
  journey: string;
  next: { id: string; title: string };
  // Only a graded topic is revealed on the stage. The illustrated journey
  // returns to its own diagram.
  topic?: string | undefined;
};
export type Outcome = {
  solved?: Solved;
  again?: boolean;
  // The bar below the lesson submits this form.
  ready?: boolean;
  retry?: boolean;
};
export const quizForm = "quiz-form";

// The bottom bar holds the submit button, outside the form.
function inQuiz(target: EventTarget | null) {
  return (
    target instanceof Element &&
    !!target.closest(`#${quizForm}, [form="${quizForm}"]`)
  );
}

export function Quiz({
  catalog,
  visit,
  restart,
  study,
  startNext,
  attempt,
  solved,
  finish,
  report,
}: {
  catalog: Record<string, Entry>;
  visit: ReturnType<typeof useUsage>["visit"];
  restart: () => void;
  startNext: (id: string) => void;
  // Remembers who sent an answer, for when the reply arrives.
  attempt: () => Attempt;
  // Runs once for a correct answer.
  solved: (attempt: Attempt) => void;
  finish?: ReactNode;
  // The diagram and the bottom bar answer along with the feedback.
  report: (outcome: Outcome) => void;
  study: Study | undefined;
}) {
  const fetcher = useFetcher<Grade>();
  const [answer, setAnswer] = useState("");
  const [submitted, setSubmitted] = useState<{
    answer: string;
    previous: typeof fetcher.data;
    keyboard: boolean;
  } | null>(null);
  const feedback = useRef<HTMLOutputElement>(null);
  const reloadPrompt = useRef<HTMLButtonElement>(null);
  const keyboardSubmitter = useRef<Element | null>(null);
  const pendingVisit = useRef<typeof visit>(null);
  const attempted = useRef<Attempt | null>(null);
  const movedOn = useRef(false);
  useLayoutEffect(() => {
    if (fetcher.state === "idle") return;
    function moved(event: Event) {
      if (event.type !== "focusin" || !inQuiz(event.target))
        movedOn.current = true;
    }
    const signs = ["focusin", "wheel", "touchmove"] as const;
    for (const sign of signs)
      document.addEventListener(sign, moved, { passive: true });
    return () => {
      for (const sign of signs) document.removeEventListener(sign, moved);
    };
  }, [fetcher.state]);
  // Register before the disabled submit button paints. Keyboard users can
  // move focus immediately, before a passive effect has a chance to run.
  useLayoutEffect(() => {
    if (fetcher.state === "idle" || !submitted?.keyboard) return;
    // If the reader moves on, switch to a polite status before the reply
    // arrives. Never pull focus back from another control.
    function moved(event: FocusEvent) {
      if (event.target === keyboardSubmitter.current) return;
      keyboardSubmitter.current = null;
      setSubmitted((current) => current && { ...current, keyboard: false });
    }
    document.addEventListener("focusin", moved);
    return () => document.removeEventListener("focusin", moved);
  }, [fetcher.state, submitted?.keyboard]);
  useEffect(() => {
    if (fetcher.state !== "idle") return;
    if (
      visit &&
      pendingVisit.current === visit &&
      fetcher.data?.correct != null
    )
      visit("quiz_submitted");
    // A fast response may keep the button focused. Disabling it while
    // waiting can also move focus to the body. Respect a move elsewhere.
    const submitter = keyboardSubmitter.current;
    if (
      submitter &&
      (document.activeElement === document.body ||
        document.activeElement === submitter)
    )
      feedback.current?.focus();
    keyboardSubmitter.current = null;
    pendingVisit.current = null;
  }, [fetcher.data, fetcher.state, visit]);
  // The fetcher retains its last response until the next request finishes.
  // Never announce it as feedback for a newly submitted answer.
  const result =
    submitted?.answer === answer &&
    submitted.previous !== fetcher.data &&
    fetcher.state === "idle" &&
    fetcher.data;
  const idle = fetcher.state === "idle";
  const journey = study?.id ?? "linked";
  const { prompt, options } = study?.quiz ?? {
    prompt: linkedPrompt,
    options: answers,
  };
  const reload = !!result && "reload" in result;
  // Before the next paint, so that a quick Enter finds the button ready.
  useLayoutEffect(() => {
    report(
      result && result.correct
        ? { solved: { journey, next: result.next, topic: result.review } }
        : {
            again: !!result && result.correct === false,
            retry: !!result && result.correct === null && !reload,
            ready: !!answer && idle && !reload,
          },
    );
  }, [answer, idle, journey, reload, report, result]);
  useLayoutEffect(() => () => report({}), [report]);
  const answeredCorrectly = useEffectEvent(solved);
  useEffect(() => {
    if (!result) return;
    if (result.correct && attempted.current)
      answeredCorrectly(attempted.current);
    attempted.current = null;
    // On a phone the reply lands behind the bottom bar, out of sight. Scroll
    // just far enough to read it with the chosen answer still in view. Wait a
    // frame because the picture above grows to show the answer.
    const frame = requestAnimationFrame(() => {
      // Leave the page alone if the reader has moved to another control.
      const active = document.activeElement;
      if (movedOn.current || (active !== document.body && !inQuiz(active)))
        return;
      (reloadPrompt.current ?? feedback.current)?.scrollIntoView({
        block: "nearest",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [result]);
  return (
    <>
      <fetcher.Form
        id={quizForm}
        method="post"
        onSubmit={() => {
          keyboardSubmitter.current = document.querySelector(
            `#${quizForm} :focus-visible, [form="${quizForm}"]:focus-visible`,
          );
          pendingVisit.current = visit;
          attempted.current = attempt();
          movedOn.current = false;
          setSubmitted({
            answer,
            previous: fetcher.data,
            keyboard: !!keyboardSubmitter.current,
          });
        }}
      >
        {/* Browsers can restore an old hidden value on reload. */}
        <input
          type="hidden"
          name="quiz"
          value={quizText({ prompt, options })}
          autoComplete="off"
        />
        <fieldset disabled={!idle || reload}>
          <legend>{prompt}</legend>
          {options.map((option, i) => (
            <label
              className="option clear-both mb-2 flex cursor-pointer gap-2 rounded-lg border p-3 text-sm has-checked:border-primary has-checked:bg-selected"
              key={option}
              data-result={
                result && result.correct !== null && answer === String(i)
                  ? result.correct
                    ? "correct"
                    : "again"
                  : undefined
              }
            >
              <input
                type="radio"
                className="mx-0 my-1 self-start accent-primary"
                name="answer"
                value={study ? study.id + "/" + i : i}
                checked={answer === String(i)}
                onChange={() => {
                  setSubmitted(null);
                  setAnswer(String(i));
                }}
              />
              {option}
            </label>
          ))}
        </fieldset>
        <output
          ref={feedback}
          aria-live={submitted?.keyboard ? "off" : "polite"}
          tabIndex={-1}
          className={
            result
              ? "result my-3.5 block text-sm [&>strong]:text-primary"
              : "sr-only"
          }
        >
          {result && (
            <>
              {result.correct && (
                <span className="award" aria-hidden="true">
                  <Trophy />
                </span>
              )}
              {result.correct !== null && (
                <strong>{result.correct ? "Correct! " : "Try again "}</strong>
              )}
              <span>{result.text}</span>
            </>
          )}
        </output>
      </fetcher.Form>
      {reload && (
        <Button
          ref={reloadPrompt}
          type="button"
          variant="action"
          className="flex"
          onClick={() => window.location.reload()}
        >
          <RotateCcw />
          Reload page
        </Button>
      )}
      {result && result.correct && (
        <>
          <div className="mb-3 text-sm text-secondary-foreground">
            <h3 className="mb-1 text-primary">Takeaway</h3>
            {result.summary}
          </div>
          {finish}
          <Button
            variant="row"
            className="mt-3"
            onClick={() => startNext(result.next.id)}
          >
            <span>
              <strong className="block text-primary">
                Next · {result.next.title}
              </strong>
              {result.next.question}
            </span>
            <ArrowRight data-icon="inline-end" />
          </Button>
          <div className="flex flex-wrap gap-x-4">
            <Review
              study={study}
              catalog={catalog}
              answer={result.review}
              quiz
            />
            <Button type="button" variant="action" onClick={restart}>
              <RotateCcw />
              Restart journey
            </Button>
          </div>
        </>
      )}
    </>
  );
}
