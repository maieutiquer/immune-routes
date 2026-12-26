import type { Entry } from "@repo/knowledge-base";
import { GraduationCap } from "lucide-react";

import { Button } from "@/components/ui/button";

import { requiredItem } from "./catalog";
import { TopicGlyph } from "./TopicGlyph";

// The question gets a stage of its own. Every topic from the lesson looks the
// same here, so the drawing can jog a memory without pointing at the answer.
export function QuizStage({
  topics,
  catalog,
  again,
  inspect,
}: {
  topics: readonly string[];
  catalog: Record<string, Entry>;
  again: boolean;
  inspect: (id: string) => void;
}) {
  return (
    <div className="quiz-stage" data-again={again}>
      <div className="quiz-prompt">
        <GraduationCap aria-hidden="true" />
        <p>
          <strong>From memory first.</strong> Stuck? Look back at a topic. Your
          answer will wait.
        </p>
      </div>
      <ul className="quiz-cast">
        {topics.map((id) => {
          const entry = requiredItem(catalog, id);
          return (
            <li key={id}>
              <Button
                variant="ghost"
                className="quiz-topic"
                data-inspect={id}
                onClick={() => inspect(id)}
              >
                <span className="quiz-glyph">
                  <TopicGlyph id={id} kind={entry.kind} size={84} />
                </span>
                {entry.title}
              </Button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
