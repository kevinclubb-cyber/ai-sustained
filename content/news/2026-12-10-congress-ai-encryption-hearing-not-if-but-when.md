---
title: "Congress opens \"Not If, But When\" hearing on AI and encryption"
seo_title: "Congress AI encryption hearing: Not If, But When"
slug: congress-ai-encryption-hearing-not-if-but-when
published: 2026-12-10T15:15:00Z
hero: "But when"
hero_label: "from the title of the hearing: Not If, But When"
deck: "A US House Homeland Security subcommittee is questioning four expert witnesses on frontier AI and encryption, after reporting that Anthropic found a way to break a leading form of post-quantum encryption."
impact: "Encryption keeps bank logins and messages private, so a weakness here reaches almost everyone. Officials say there is no immediate, widespread threat."
description: "Congress's \"Not If, But When\" hearing on AI and encryption: the Anthropic findings behind it, the NSA's warning and the Chrome deadline, explained."
status: developing
single_source: false
topic: "AI safety"
facts:
  - "A US House subcommittee has opened a hearing on AI and encryption called \"Not If, But When\"."
  - "The committee says it follows reporting that Anthropic \"discovered a way to break a leading form of post-quantum encryption\"."
  - "Two days earlier, Anthropic banned its own Claude models from being used to find new ways to break widely used cryptography."
  - "The NSA calls the AI discoveries a \"significant threat\". Officials say there is no immediate, widespread one."
  - "Four expert witnesses are giving evidence. None is from an AI lab."
sources:
  - name: "House Homeland Security Committee"
    url: "https://homeland.house.gov/2026/12/03/media-advisory-ogles-announces-hearing-to-assess-us-resilience-against-ai-threats-encryption-risks-and-major-it-failures/"
  - name: "TechCrunch"
    url: "https://techcrunch.com/2026/12/08/anthropic-bans-use-of-claude-to-research-vulnerabilities-in-widely-used-encryption/"
  - name: "Reuters (via Claims Journal)"
    url: "https://www.claimsjournal.com/news/national/2026/12/07/341672.htm"
  - name: "BBC (via Yahoo News)"
    url: "https://www.yahoo.com/news/science/articles/openai-anthropic-discovery-prompted-us-205630383.html"
  - name: "Forbes"
    url: "https://www.forbes.com/sites/ariredbord/2026/12/09/ai-labs-uncover-encryption-weaknesses-and-trigger-a-race-to-secure-the-internet/"
  - name: "CyberScoop"
    url: "https://cyberscoop.com/anthropic-claude-post-quantum-encryption-research/"
why: "Encryption keeps a bank login, an email or a message private on its way across the internet, so a weakness in the maths underneath reaches almost everyone. The official warnings point two ways at once: the NSA says the AI companies' discoveries pose \"a significant threat to cryptographic systems protecting sensitive information\", while its joint statement with the White House cyber office and CISA says they \"do not present an immediate and widespread threat\". The committee's notice and the labs' own account differ too. Anthropic and OpenAI say the weaknesses they found do not affect NIST's post-quantum standards, and Anthropic's separate research on those standards described a theoretical attack, not a practical one."
explain:
  - term: "Post-quantum encryption"
    meaning: "Encryption designed to stay safe even against future quantum computers. ML-KEM and ML-DSA are two of the US standards for it, and governments are urging organisations to move to it sooner."
  - term: "Elliptic curve cryptography"
    meaning: "A family of encryption maths in wide use today to secure websites and logins. It is not post-quantum: a large enough quantum computer could break it."
  - term: "Usage policy"
    meaning: "The rules on what customers may use an AI company's models for. Anthropic's update on 8 December covers research aimed at finding new ways to break widely used cryptography."
  - term: "Subcommittee hearing"
    meaning: "A public session where members of a smaller panel of a congressional committee question invited witnesses. This one belongs to the House Homeland Security Committee."
next:
  - "What the four witnesses told the subcommittee: Rob Lee of Dragos, Stacy O'Mara of Armadin, Tatyana Bolton of the Operational Technology Cybersecurity Coalition and Aya Ibrahim of the AI Now Institute. The hearing is on the committee's YouTube channel."
  - "15 March 2027, when Google says Chrome stops trusting certificate chains built on P-256 keys, a widely used elliptic curve standard."
  - "The first half of 2027, the date Anthropic and OpenAI have brought forward for their own move to post-quantum encryption."
timeline:
  title: "AI and encryption: the story so far"
  events:
    - date: "May 2026"
      text: "Anthropic gives members of the House Homeland Security Committee one of the first live demonstrations of its Mythos model to Congress, showing how advanced AI can find software vulnerabilities."
    - date: "30 Nov 2026"
      text: "Anthropic publishes research on a theoretical quantum attack on the maths behind two new US post-quantum standards, ML-KEM and ML-DSA. It says the results have no practical consequences for today's systems."
    - date: "2 Dec 2026"
      text: "The NSA says discoveries by leading AI companies pose \"a significant threat to cryptographic systems protecting sensitive information\". A joint statement says they \"do not present an immediate and widespread threat\"."
    - date: "3 Dec 2026"
      text: "The House Homeland Security Committee announces the hearing, citing reporting that Anthropic has \"discovered a way to break a leading form of post-quantum encryption\"."
    - date: "5 Dec 2026"
      text: "Anthropic and OpenAI say they separately found weaknesses in some of the cryptography that protects the internet, and that NIST's post-quantum standards are not affected."
    - date: "7 Dec 2026"
      text: "The New York Times reports, citing unnamed sources, that the weakness is in elliptic curve cryptography. Neither lab has confirmed it."
    - date: "8 Dec 2026"
      text: "Anthropic bans the use of its Claude models for research aimed at finding new ways to break widely used cryptography."
    - date: "8 Dec 2026"
      text: "Microsoft asks for a US law on frontier AI. Among its proposals: AI built to break encryption off limits to private companies."
      story: microsoft-ai-slipping-beyond-our-control
    - date: "10 Dec 2026"
      text: "The House Homeland Security cybersecurity subcommittee holds \"Not If, But When\", from 10am in Washington, 3pm UK time."
      story: congress-ai-encryption-hearing-not-if-but-when
quote:
  text: "If we fail to prepare, it is no longer a question of if, but when, we face this threat and its devastating impacts."
  by: "Andy Ogles, chairman of the House Homeland Security subcommittee on cybersecurity and infrastructure protection"
  context: "in the committee's notice of the hearing, 3 December 2026"
---

Congress just opened an AI encryption hearing called "Not If, But When". Not a reassuring title.

The trigger, in the committee's own words: reporting that Anthropic "discovered a way to break a leading form of post-quantum encryption", the kind built to survive quantum computers. Like discovering the new lock picks easier than the old one.

Two days ago Anthropic banned its own Claude models from being used to find new ways to break widely used cryptography. The NSA calls the AI discoveries a "significant threat", while officials say there's no immediate, widespread one. The hearing runs until about 18:00 UK time today.

For a sense of scale, that's roughly:

- Encryption guards your banking app, your email and your messages. So, most of your day.
- The lab at the centre of it has told its own AI to stop looking. Not many products get banned for being too good at maths.
- Four expert witnesses, none from an AI lab. A hearing on a burst pipe, minus the plumber.

For years the threat to encryption was quantum computers, always a decade away. This month it's AI models people already use at work. The deadline appears to have moved.
