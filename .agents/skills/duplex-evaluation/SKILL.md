---
name: duplex-evaluation
description: Design controlled voice, avatar and screen trials, compare Nuplex, interpret lip sync and analyze private v6 scorecards with separate Anam-to-voice results.
---

# Test whether the interface helps

Start with one outcome, comparison and denominator. Choose a task the strongest available voice baseline could complete. Read [the trial protocol](references/trials.md) for the matching rules, measurement caveats, controls and decision thresholds.

1. Separate input perception, visual output, local reactions and end-to-end provider changes. Fix voice, model, prompt, task difficulty, call limit and reply timing wherever possible. Counterbalance the order and use fresh calls.
2. Define a concrete answer or later human behavior, plus harms such as unnecessary interruptions and confident mistakes. Collect trust before checking correctness. Keep attempts that failed to start in a separate denominator.
3. Inspect the actual sharing timeline and scorecard availability. Analyze a local export with [summarize.mjs](scripts/summarize.mjs). From the repo root run the following using your own private export path.

~~~sh
node .agents/skills/duplex-evaluation/scripts/summarize.mjs /path/to/Duplex-runs.json
~~~

4. Match call limits and planned Anam video time. Check `voiceFrom` for an actual switch, including zero. Keep switched runs out of continuous-avatar comparisons. For a randomized test, preserve assigned groups and report early exits separately.
5. Report group sizes, missingness, medians, correct and checked counts, high-trust errors and potential confounders. The script groups coarse conditions. Review matching privately before attributing a difference to one variable. Repeated calls by one person are not independent subjects.

End with the best-supported finding, an explicit uncertainty and the smallest experiment that could reverse the conclusion. Never substitute API success, novelty or a cue count for task success.
