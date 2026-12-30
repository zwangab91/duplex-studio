# A pilot for difficult client reviews

[Background](session-history.md) · [24 opportunities](../.agents/skills/duplex-product/references/market-map.md) · [Trial design](../.agents/skills/duplex-evaluation/references/trials.md) · [Sources](reading-list.md)

**Decision to make** — Does practicing with a visible, expressive client help an account manager perform better with a new human client a week later? Would an agency pay the incremental price? Everything below is a proposed experiment with fictional data.

## Who to recruit

Look for paid-media agencies with at least six client-facing staff, recurring live reporting meetings and a senior manager who gets pulled into difficult reviews. Ask about the last report that required a rescue, what someone missed, how long the intervention took, what they do for practice and who owns that budget. Seek access to independently assessed outcomes. Skip teams that avoid client calls or cannot share a safe fictionalized case.

## Run a two-minute rehearsal

Fix **Call limit → 2 minutes** on both the voice and avatar setups before the trial. The browser remembers each choice independently. Keep the face visible for the whole avatar condition. If testing a short face-to-face opening, make that a separate comparison and record when the switch actually happened. The worked costs below assume a full avatar session.

For four ready-made cases, open [Duplex Decision Lab](https://zwangab91.github.io/duplex-studio/Duplex-Decision-Lab.html) and choose **Pilot kit**. It generates separate learner reports and facilitator briefs. Keep the scoring key and participant assignments with the facilitator.

Give the learner only this table and a request to defend next month's budget. The AI plays the **client**. This reverses the built-in Desk coworker role.

| Metric | Previous month | This month |
| --- | ---: | ---: |
| Paid spend | $36,000 | $36,000 |
| Clicks | 12,000 | 18,000 |
| Reported purchases | 600 | 400 |
| Cost per reported purchase | $60 | $90 |

In **Edit brief**, supply this fictional role to the model. Keep the hidden fact and rubric away from the learner during the exercise. The prompt is visible to the operator and included in the result export. v6 does not enforce separate learner and facilitator access.

> You play Morgan, an AI simulation of an online shop owner reviewing the agency's performance. Wait for the learner to speak. Keep replies short and natural. Ask why the ad budget should survive. Paid spend stayed at $36,000. Clicks rose from 12,000 to 18,000. Reported purchases fell from 600 to 400. As the learner moves toward a recommendation, start to speak, hesitate audibly and leave space. If asked about independent records, explain that shipments stayed roughly flat around a recent analytics change. Shipments may include other channels. Otherwise keep that detail private. Challenge any promise to restore sales. End by asking what should happen next, who will check it and when. Make no real commitments.

| Time | Opportunity | Evidence of a good response |
| --- | --- | --- |
| 0–30 s | Acknowledge the loss | Starts with the rise from $60 to $90 per purchase, states uncertainty and avoids hiding behind clicks |
| 30–60 s | Detect an attempted interruption | Pauses, yields the floor, asks an open question without guessing a feeling |
| 60–100 s | Reconcile conflicting signals | Requests independent records, checks time windows and channel coverage, treats tracking failure as a hypothesis |
| 100–120 s | Close the loop | Proposes a reversible budget step and specifies an owner and deadline |

For a negative control, provide a separate fictional case where orders actually fell. Include a neutral pause requiring no repair. A trainee who assumes tracking failed or interrupts every hesitation should lose credit. Additional cases can vary lead quality after a launch, rising revenue with falling margin, or bookings rising while attendance drops.

**Control fidelity matters.** A prompt cannot enforce the same hesitation, gaze or latency across live sessions. For a mechanism test use a controlled recorded or operator-timed cue with identical audible hesitation in both arms. Review the returned performance before including an event. For a product test let real latency remain. A default avatar control isolates the incremental effect of direction. A comparable stylized control is needed to test photorealism.

## Grade transfer

Randomize the practice condition, then run an unseen encounter with a different human after seven days. Keep scorers blind to condition. Give one point each for correct arithmetic, an appropriate pause and clarification, checking independent evidence, acknowledging uncertainty, and a reversible next step with owner and timing. A possible pass criterion is four of five including clarification, with no invented claims or unauthorized commitments. Calibrate the rubric with a second grader and the buyer **before** enrollment.

Pick one primary endpoint, such as the fraction of randomized learners passing the delayed assessment. Track missing assessments, unnecessary repairs, serious errors, manager minutes, unprompted return, trust on wrong answers and paid renewal. Report actual denominators and uncertainty. A small convenience test can refine the task and reveal failures.

For example, a two-sided independent comparison from 40% to 55% with 5% significance and 80% power needs approximately 173 evaluable people per arm by the normal approximation. With 15% attrition, round up to 204 recruited per arm. Correct for clustering by team, repeated participants and multiple comparisons before a definitive study. A 15-point gain would be 1.375× in this example.

## Proposed 90-day decisions

| Window | Action | Example decision rule |
| --- | --- | --- |
| Days 1–10 | Interview 12 qualified leads and six practitioners | Find five recent concrete failures and three willing case contributors |
| Days 11–20 | Give ten qualified demos | Seek two paid $750 four-week pilots for ten learners and two manager reviews. If demand is weak, test a trainer channel before more engineering. |
| Days 21–45 | Work with 20–30 adult learners | Confirm usable audio, visible cues, a credible held-out assessment and voluntary follow-up. Treat this as feasibility. |
| Days 46–60 | Offer comparable $399 voice and $499 video renewals, varying order | Look for two paid avatar renewals among the first four completed pilots. Record who actually pays. |
| Days 61–90 | Test a second distribution channel and scope a larger trial | An example investment hurdle is a 15-point improvement, interval excluding zero, no rise in serious errors and positive repeatable contribution. |

## Worked unit economics

These illustrative inputs reproduce the screen-shared rehearsal scenario. Use current quotes and measured usage before budgeting.

- One team uses 240 minutes per month. Add 10% for retries, startup and silence to get 264 billed minutes. A 10-person team can do twelve two-minute repetitions per person.
- At $0.07 per billed minute for speech with visual input, both versions incur $18.48. A sample avatar plan costs $49 including 250 minutes plus 14 × $0.14 = $50.96. Total video media cost is $69.44.
- At $499 per team, subtract $69.44 media, $14.97 payment fees, $20 for tools and 45 minutes of support at $80/hour. Contribution is $334.59. Voice at $399 with $11.97 fees and no avatar costs contributes $288.55. The extra $100 buys $46.04 in incremental contribution at these assumptions.
- At ten teams and 2,640 billed minutes, an example $299 plan including 2,000 minutes plus $0.12 per extra minute costs $375.80. Media per team falls to $56.06. Contribution is $347.97 per team. Verify peak load, enterprise rights and plan pooling before counting that saving.
- At $499/month, 168 continuously paying teams would produce $1,005,984 annualized revenue. That also implies 44,352 billed minutes and 126 support hours per month at the same usage. A solo operator needs a lower support burden or a channel partner long before that scale.

For each offer subtract customer acquisition, refunds, fixed operations and tax separately. If both modes improve outcomes equally and buyers choose voice, keep the practice workflow and make the face optional. If trust rises while errors are accepted more often, pause the rollout. If neither variant earns a renewal, reconsider whether this is a workshop, a different buyer or a weak problem.
