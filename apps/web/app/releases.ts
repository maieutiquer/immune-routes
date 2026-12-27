// Selected highlights only, newest first. Use the UTC completion time of
// the production Chrome check. See docs/release.md before adding a run.
export const releases = [
  {
    run: "52019031542",
    verified: "2026-12-26T23:03:41Z",
    updates: [
      {
        category: "Navigation",
        title: "Preview map labels",
        summary:
          "On a touch screen, hold a topic on the full map to see its name or tap to open it. Background motion pauses while you drag or pinch.",
        href: "/?map=all",
        action: "Explore the full map",
        artwork: ["dendritic", "Cell"],
      },
    ],
  },
  {
    run: "52010213695",
    verified: "2026-12-26T21:39:36Z",
    updates: [
      {
        category: "Practice",
        title: "Who’s that cell?",
        summary:
          "Use a silhouette and a clue to name six cells, molecules or organs. Miss a card and you’ll see it again before the round ends.",
        href: "/practice",
        action: "Play a round",
        artwork: ["neutrophil", "Cell"],
      },
      {
        category: "Scientific clarification",
        title: "MHC II beyond the B-cell example",
        summary:
          "The lesson showed a B cell displaying a peptide on MHC II. The revised topic explains that dendritic cells and macrophages can do this too.",
        href: "/?topic=mhc",
        action: "Read the revised topic",
        artwork: ["macrophage", "Cell"],
      },
    ],
  },
  {
    run: "51960244373",
    verified: "2026-12-26T14:40:53Z",
    updates: [
      {
        category: "Study guide",
        title: "Pick up where you left off",
        summary:
          "Save your place on this device or sync it to your account. Find unread or revised topics in the library.",
        href: "/guide",
        action: "Open the study guide",
        artwork: ["bcell", "Cell"],
      },
    ],
  },
  {
    run: "51903102138",
    verified: "2026-12-26T05:49:02Z",
    updates: [
      {
        category: "Evidence",
        title: "Trace a claim to its source",
        summary:
          "Search the evidence index by topic, source or claim number. See what the source supports, where its limits lie and which lessons use it.",
        href: "/evidence",
        action: "Browse the evidence",
        artwork: ["tcell", "Cell"],
      },
    ],
  },
  {
    run: "51894908085",
    verified: "2026-12-26T04:53:29Z",
    updates: [
      {
        category: "Accessibility",
        title: "Move around the atlas without dragging",
        summary:
          "Zoom in, then use the pan controls to move across the network. With a keyboard, you can skip straight to the lesson and follow focus as the diagram changes.",
        href: "/?map=all",
        action: "Try the map controls",
        artwork: ["nk", "Cell"],
      },
    ],
  },
  {
    run: "51877720808",
    verified: "2026-12-26T01:50:36Z",
    updates: [
      {
        category: "Lessons",
        title: "Eight new journeys through the immune system",
        summary:
          "Follow a T cell through the thymus, compare how antibodies recruit different cells or explore how our own cells keep complement in check.",
        href: "/?journey=thymic-selection&view=mechanism",
        action: "Follow a T cell",
        artwork: ["thymus", "Organ"],
      },
    ],
  },
] as const;
