import { edges } from "@repo/knowledge-base/network";

export const labelledLimit = 6;

// A neighbour keeps its place in published edge order. History and the
// lesson affect emphasis only, never position or arrow direction.
export function neighbourhood(
  focus: string,
  previousTopic?: string,
  lessonTopics: readonly string[] = [],
) {
  return edges.flatMap(({ from, to }, index) => {
    if (from !== focus && to !== focus) return [];
    const id = from === focus ? to : from;
    return [
      {
        index,
        id,
        previous: id === previousTopic,
        lesson: lessonTopics.includes(id),
      },
    ];
  });
}

export type Neighbours = ReturnType<typeof neighbourhood>;
