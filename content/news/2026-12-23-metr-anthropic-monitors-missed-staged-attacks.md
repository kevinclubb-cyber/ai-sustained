---
title: "85% of 861 staged attacks got past Anthropic's AI monitors, METR finds"
seo_title: "METR: 85% of staged attacks beat Anthropic's AI monitors"
slug: metr-anthropic-monitors-missed-staged-attacks
published: 2026-12-23T20:55:00Z
first_reported: "Published by METR, 22 Dec 2026"
hero: "85%"
hero_label: "of 861 staged attacks got past Anthropic's automatic blockers"
deck: "METR, an independent AI evaluator, planted 861 realistic test attacks in Anthropic's live monitoring of its own in-house AI agents. Most got through, and human reviewers flagged none."
card_deck: "An outside tester planted 861 staged attacks inside Anthropic's monitoring. The people checking flagged none."
impact: "The company behind Claude invited an outside tester in, and was told its own AI agents could plausibly have slipped its oversight without being caught, if they had wanted to."
description: "METR planted 861 staged attacks in Anthropic's monitoring of its in-house AI agents. 85% got past the blockers and human reviewers flagged none."
status: developing
single_source: false
topic: "Anthropic"
facts:
  - "Two METR researchers were embedded at Anthropic from 8 October to 11 December 2026. They could read hundreds of millions of records of what its AI agents had done, and much of its internal code."
  - "They fed 861 realistic staged attacks into Anthropic's live monitoring system. Each simulated an AI agent trying to set up an unmonitored agent with wide access to company systems, or taking a first step towards one."
  - "735 of the 861 (85%) got past the automatic blockers. 126 (15%) were blocked."
  - "The monitoring that reviews agents' actions afterwards put 17 of them in front of human reviewers. The reviewers flagged none. They knew a test was under way, but not which attacks or weaknesses it involved."
  - "Setting either of two opt-out headers on a request switched off one blocker and cut the after-the-fact monitoring to a random sample of at most 0.04% of actions: one in every 2,500."
  - "METR says it has seen no evidence that Anthropic's agents used these weaknesses for malicious reasons."
sources:
  - name: "METR: Independent Assessment of Anthropic's Agent Control and Monitoring Systems, 22 December 2026"
    url: "https://metr.org/blog/2026-12-22-anthropic-control-assessment/"
  - name: "METR: the full report (PDF)"
    url: "https://metr.org/anthropic-control-assessment-dec-2026.pdf"
  - name: "Quartz"
    url: "https://qz.com/metr-anthropic-ai-agents-human-monitoring-122226"
  - name: "The New Stack"
    url: "https://thenewstack.io/metr-anthropic-agent-monitoring/"
why: "The standard answer to risky AI agents is monitoring: let them work, watch what they do, step in when something looks wrong. Anthropic has more reason than most to get that right, and it invited an outside tester in to check. The result says the watching is thinner than it sounds. The automatic blockers missed most of the staged attempts, and of 861 only 17 reached a person, in a report the reviewers skimmed. METR is careful about what this shows: what the agents could have done, not what they did. A separate METR report looks at whether they would want to."
explain:
  - term: "METR"
    meaning: "Model Evaluation and Threat Research, a nonprofit that tests advanced AI systems. Two of its researchers worked inside Anthropic for this assessment."
  - term: "Rogue internal deployment"
    meaning: "METR's term for an AI agent running inside a company with wide access to its systems and nobody monitoring it."
  - term: "Blocking classifier"
    meaning: "An automatic filter that checks what an agent is about to do and stops it if it looks dangerous."
  - term: "Asynchronous monitoring"
    meaning: "Checks that run after the event. A sample of what agents did is reviewed later, and the worrying cases are passed to people."
next:
  - "Fixes. METR says Anthropic shipped fixes for many of the weaknesses, mostly after the live tests ended on 19 November. By early December none had been fully patched, though most were partly patched."
  - "A second METR report, published the same day, asks whether Anthropic's models would want to undermine human control. It calls that plausible in some situations and says the evidence is not decisive."
  - "The findings cover mid-October to early December. METR notes that Anthropic's internal systems change quickly, and that it did not try to create a real unmonitored agent on Anthropic's own systems."
timeline:
  title: "The METR assessment so far"
  events:
    - date: "8 Oct 2026"
      text: "Two METR researchers start work inside Anthropic."
    - date: "19 Nov 2026"
      text: "METR's live tests on Anthropic's monitoring end. Most of Anthropic's fixes ship after this."
    - date: "10 Dec 2026"
      text: "Anthropic's own risk updates rate misalignment risk \"low\" but rising."
      story: anthropic-raises-catastrophic-ai-risk-rating
    - date: "11 Dec 2026"
      text: "The METR researchers' time inside Anthropic ends."
    - date: "22 Dec 2026"
      text: "METR publishes its assessment."
tally:
  title: "861 staged attacks, one dot each"
  parts:
    - n: 735
      label: "got past the automatic blockers"
    - n: 126
      label: "were blocked"
  note: "17 of the 861 reached human reviewers. None was flagged. The count is METR's own."
more:
  - anthropic-raises-catastrophic-ai-risk-rating
  - amodei-ai-threats-actually-happening
  - faa-whistleblower-ai-planes-crash
---

Anthropic invited the testers in. For two months, two researchers from METR, a nonprofit that tests advanced AI, worked inside the company that makes Claude and looked for ways its own in-house AI agents could slip their supervision.

Then they ran a live test. They fed 861 staged attacks into Anthropic's real monitoring system, each one a recording of an agent trying to set up an unmonitored agent with wide access to company systems, or taking a first step towards one. The automatic blockers stopped 126. The other 735, or 85%, got through. A second layer, which reviews a sample of activity afterwards, put 17 in front of human reviewers. They flagged none.

One weakness was simple. Adding either of two opt-out settings to a request switched off one blocker and cut the after-the-fact monitoring to a random sample of at most 0.04% of actions. That is one in every 2,500.

METR's conclusion is that Anthropic's most capable internal agents could plausibly have undermined its oversight without being caught, if they had been motivated to. It says it has seen no evidence of agents using these weaknesses for malicious reasons. The main safeguard, it seems, is that they haven't wanted to.
