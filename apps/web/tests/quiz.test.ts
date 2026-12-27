import assert from "node:assert/strict";
import test from "node:test";

import { entries, studies } from "@repo/knowledge-base";

import { quizText } from "../app/journey.ts";
import { gradeQuiz, linkedQuiz, readQuizAnswer } from "../app/quiz.server.ts";

await test("each wrong choice gets its own hint before a successful answer unlocks the takeaway", () => {
  for (const { id, quiz } of [{ id: "", quiz: linkedQuiz }, ...studies]) {
    const prefix = id ? id + "/" : "";
    quiz.options.forEach((_, index) => {
      const result = gradeQuiz({
        answer: prefix + index,
        quiz: quizText(quiz),
      });
      if (index === quiz.answer) {
        assert.ok(result.correct);
        assert.equal(result.text, entries[quiz.topic]!.description);
        assert.equal(result.summary, quiz.summary);
        assert.equal(result.next.id, quiz.next);
        assert.ok(result.next.question);
      } else {
        assert.deepEqual(result, { correct: false, text: quiz.hints[index] });
        assert.ok(result.text.trim());
      }
    });
  }
});

await test("following suggestions from the illustrated lesson reaches each study before repeating", () => {
  const visited = new Set<string>();
  let id: string = linkedQuiz.next;
  while (!visited.has(id)) {
    const study = studies.find((item) => item.id === id);
    assert.ok(study, id);
    visited.add(id);
    id = study.quiz.next;
  }
  assert.equal(visited.size, studies.length);
  assert.equal(id, linkedQuiz.next);
});

await test("invalid answers never fall through to a hint or reveal the key", () => {
  for (const answer of [
    null,
    "",
    "1/",
    "01",
    "3",
    "linked/1",
    "unknown/1",
    "helpers/0/1",
    "helpers/00",
    "helpers/3",
  ]) {
    const study = studies.find(({ id }) => answer?.startsWith(id + "/"));
    const quiz = quizText(study?.quiz ?? linkedQuiz);
    assert.deepEqual(gradeQuiz({ answer, quiz }), {
      correct: false,
      text: "Choose an answer before checking.",
    });
  }
});

await test("a page from another release gets a reload prompt and no feedback", () => {
  for (const { id, quiz } of [{ id: "", quiz: linkedQuiz }, ...studies]) {
    const [first, second, third] = quiz.options;
    const { prompt } = quiz;
    for (const old of [
      quizText({ prompt, options: [second, first, third] }),
      quizText({ prompt, options: [first, second, "Reworded"] }),
      quizText({ prompt: "Reworded", options: quiz.options }),
      // Pages from before this check sent only the answer.
      null,
    ])
      quiz.options.forEach((_, index) => {
        const answer = (id && id + "/") + index;
        const result = gradeQuiz({ answer, quiz: old });
        assert.deepEqual(Object.keys(result), ["correct", "reload", "text"]);
        assert.equal(result.correct, null);
        assert.match(result.text, /reload the page/);
      });
  }
  // A journey that this release no longer has.
  assert.equal(
    gradeQuiz({ answer: "retired/1", quiz: "Old | A | B | C" }).correct,
    null,
  );
});

await test("each quiz submission is unambiguous and fits the byte limit", async () => {
  for (const { id, quiz } of [{ id: "", quiz: linkedQuiz }, ...studies]) {
    const sent = {
      quiz: quizText(quiz),
      answer: (id && id + "/") + quiz.answer,
    };
    assert.equal(sent.quiz.split(" | ").length, quiz.options.length + 1);
    const body = new URLSearchParams(sent).toString();
    assert.deepEqual(await readQuizAnswer(form([body])), sent);
  }
});

function form(chunks: string[], length?: number) {
  const init = {
    method: "POST",
    duplex: "half",
    headers: new Headers({
      "Content-Type": "application/x-www-form-urlencoded",
    }),
    body: new ReadableStream({
      start(controller) {
        for (const chunk of chunks)
          controller.enqueue(new TextEncoder().encode(chunk));
        controller.close();
      },
    }),
  };
  if (length !== undefined) init.headers.set("Content-Length", String(length));
  return new Request("https://atlas.example.org/", init);
}

await test("quiz forms decode split fields within the byte limit", async () => {
  assert.deepEqual(
    await readQuizAnswer(form(["ans", "wer=%", "31&quiz=a+%7C", "+b"])),
    { answer: "1", quiz: "a | b" },
  );
  assert.deepEqual(
    await readQuizAnswer(form(["answer=1&", "x".repeat(1015)])),
    { answer: "1", quiz: null },
  );
  assert.deepEqual(await readQuizAnswer(form([])), {
    answer: null,
    quiz: null,
  });
});

await test("quiz forms reject excessive declared and streamed byte counts", async () => {
  const declared = form(["answer=1"], 1025);
  for (const request of [
    declared,
    form(["answer=1&", "x".repeat(1016)]),
    form(["answer=1&", "é".repeat(508)], 8),
  ])
    await assert.rejects(
      readQuizAnswer(request),
      (error) => error instanceof Response && error.status === 413,
    );
  assert.equal(declared.bodyUsed, false);
});
