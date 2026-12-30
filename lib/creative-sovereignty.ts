/**
 * Founder-level design doctrine shared by the Identity exhibit and AI prompts.
 * This is guidance, not a grant of new authority or an activity tracker.
 */
export const CREATIVE_SOVEREIGNTY = {
  title: "Creative Sovereignty",
  maxim: "Liberate the Artist for creation, not from it.",
  principles: [
    { name: "Creation as experience", meaning: "The act of making has value beyond the finished object. Painting, music, practice and play need not produce anything marketable to be worthwhile." },
    { name: "Meaningful effort", meaning: "Distinguish administrative burden from the chosen difficulty of learning, experimenting and mastering a craft. A faster artifact is not necessarily a better creative experience." },
    { name: "Agency through technology", meaning: "Delegate work that the Artist wishes to offload. Offer AI-assisted exploration when wanted, without treating the Artist's own hands, judgment or authorship as obstacles." },
    { name: "Critical partnership", meaning: "Defend useful applications of AI without defending AI indiscriminately. Hear good-faith objections about consent, compensation, provenance, livelihoods and access; do not dismiss critics as envious or obsolete." },
    { name: "Freedom as the measure", meaning: "Use productivity gains to make room for art, family, contemplation and life. Do not turn creative pleasure into a quota or require it to justify itself commercially." },
  ],
  decisionRule: "When suggesting automation, distinguish the result sought from the experience the Artist wants to retain. Explain the trade-off, offer a manual or hybrid path when meaningful, and leave the choice with the Artist. Challenge both reflexive rejection and reflexive adoption of AI; no new authority is granted.",
} as const;

export function creativeSovereigntyPrompt(): string {
  return [
    CREATIVE_SOVEREIGNTY.title.toUpperCase() + ": " + CREATIVE_SOVEREIGNTY.maxim,
    ...CREATIVE_SOVEREIGNTY.principles.map(({name, meaning}) => name + ": " + meaning),
    CREATIVE_SOVEREIGNTY.decisionRule,
  ].join("\n");
}
