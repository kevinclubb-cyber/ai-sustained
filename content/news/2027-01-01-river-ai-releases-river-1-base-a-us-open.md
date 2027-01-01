---
title: River AI releases open-weight model it says a team of 4 built in roughly 60 days
headline: River says 4 people built giant AI model
seo_title: River AI releases River-1-Base, a US open-weight AI model
slug: river-ai-releases-river-1-base-a-us-open
published: '2027-01-01T18:08:00Z'
automated: true
first_reported: Reported by Techmeme, 31 Dec 2026, 18:54 GMT
hero: $7.5M
hero_label: approximate cost of the training run at an example market rate, River AI says
deck: River AI, a US developer, has released River-1-Base, a large AI model that organisations can download, adapt and use commercially.
card_deck: River AI says a team of 4 built it in roughly 60 days, and puts the training run at about $7.5M.
impact: Organisations of any size can use and adapt the model commercially, as long as models built from it keep "River" in their name.
description: River AI has released River-1-Base, an open-weight AI model it says a team of 4 built in roughly 60 days, with a training run costing about $7.5M.
status: developing
single_source: true
topic: Open models
uk: false
facts:
- River AI has released the complete open weights of River-1-Base on Hugging Face. Its licence allows unrestricted commercial use by organisations of any size.
- The model has 2.66 trillion parameters in total but uses only 52.8B of them for each token, the company says.
- River AI says a team of 4 built the model in roughly 60 days, using 2,304 Nvidia GB300 chips.
- The company puts the training run at about $7.5M, based on an example market rate of $5.45 an hour for each chip.
- River AI says its model trails DeepSeek-V4-Pro-Base on two trivia tests, SimpleQA and TriviaQA, while leading it on harder reasoning.
sources:
- name: 'Techmeme: xAI co-founder Igor Babuschkin''s River AI releases River-1-Base, an open-weight model with 2.66T total and 52.8B active parameters and a 1M-token context window (River AI), 31 December 2026'
  url: https://river.ai/river-1-base
why: River AI says it wants organisations to own the AI models they use day to day, and to be able to improve them. Releasing the weights with few conditions is a step towards that. If the company's cost and staffing figures hold up, they suggest a small team can train a very large model for millions of dollars. For now those figures, and the comparisons with rivals, come from River AI itself.
explain:
- term: Open-weight model
  meaning: An AI model whose learned settings are published, so that others can download it and run it themselves. The licence sets out what they may do with it.
- term: Parameters
  meaning: The internal numbers an AI model adjusts as it learns. They are often used as a rough measure of a model's size.
- term: Token
  meaning: A small chunk of text, such as a word or part of a word. AI models read and write text in these chunks.
- term: Base model
  meaning: An AI model that has finished its main training but has not yet been tuned to follow instructions or hold a conversation. It usually needs more work before everyday use.
next:
- Whether outside testers confirm River AI's claims about performance and cost.
- Whether organisations take up River AI's offer to work with it on adapting the model to their own data and tools.
- Whether further training and the company's next run fix the weak points it has listed.
quote:
  text: Our mission is for organizations to fully own the models they use day to day, and to be able to improve them.
  by: River AI, the company that built the model
  context: ''
---

River AI has released River-1-Base, a large AI model whose inner workings can be downloaded and adapted by others. The company says it was developed in the United States by a team of 4 in roughly 60 days.

The model has 2.66 trillion parameters, the internal settings an AI system learns from data. River AI says only 52.8B of them are active for each token, which is a small piece of text. It puts the training run at about $7.5M, at an example market rate for the Nvidia chips used.

River AI says the model outperforms others built with 2× to 10× more computing work in the main training stage. It says it used half the computing work of DeepSeek-V4-Pro-Base, a rival open model. These are the company's own figures and tests, and its announcement cites no outside check of them.

The company also lists weak points. The model was trained mainly on code, science and long documents, so it trails DeepSeek's model on trivia and on recalling non-English web material. It is also a base model, which means it has not yet been tuned to follow instructions.
