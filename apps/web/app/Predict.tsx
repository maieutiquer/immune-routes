import type { Prediction } from "@repo/knowledge-base/predictions";
import { Lightbulb } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";

// A guess is a way into the next step. It has no score and either choice leads
// to the same explanation.
export function Predict({
  prompt,
  options,
  answer,
  reveal,
  claims,
}: Prediction) {
  const [choice, setChoice] = useState<number>();
  const made = choice !== undefined;
  return (
    <section className="predict" aria-label="Take a guess">
      <h3>
        <Lightbulb aria-hidden="true" /> Take a guess
      </h3>
      <p>{prompt}</p>
      <div className="grid gap-2">
        {options.map((option, i) => (
          <Button
            key={option}
            variant="ghost"
            className="predict-option"
            aria-pressed={choice === i}
            data-answer={made && i === answer}
            onClick={() => setChoice(i)}
          >
            {option}
          </Button>
        ))}
      </div>
      <div aria-live="polite" className="predict-result">
        {made && (
          <span className="predict-reveal" key={choice}>
            <strong>
              {choice === answer
                ? "That’s what happens. "
                : "Here’s the twist. "}
            </strong>
            {reveal}{" "}
            {claims.map((id) => (
              <a
                key={id}
                className="predict-source"
                href={"/evidence?claim=" + id}
                target="_blank"
                rel="noopener"
                aria-label={`Source ${id}, opens in a new tab`}
              >
                Source {id}
              </a>
            ))}
          </span>
        )}
      </div>
    </section>
  );
}
