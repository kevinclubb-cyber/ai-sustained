// Stop Press: a daily game. Three draft headlines, one wrong word in each. Cloudflare Pages Function at /api/stop-press.
//
//   GET  /api/stop-press?n=3                 the three drafts for edition n: words and the reporter's note, no answers
//   POST /api/stop-press { n, d, t }         the player tapped word t of draft d -> was it the wrong one, the correction,
//                                            why, and the story behind the headline
//   POST /api/stop-press { n, done, score }  the edition is finished -> how the score compares with today's players
//
// No AI is called and nothing costs money per play. Every draft is written by hand from a story already published
// on ai-sustained.com, and the explanation is checked against that story. The answers live only in this file, so
// the page never holds one before the player has chosen.
//
// WHY THE DRAFTS ARE SERVED FROM HERE AND NOT WRITTEN INTO THE PAGE: each draft is a deliberately false headline.
// It must never appear in the page's HTML, a social preview, the sitemap, the feed or a search result. Responses
// carry "noindex" and are never cached. Do not copy a draft into a meta tag, a share text or an article.
//
// ADDING AN EDITION (the editor's guide):
//   1. Pick three stories already on the site. For each, write a headline that is true except for ONE word.
//   2. Split it into words in `h`. `x` is the position of the wrong word, counting from 0. `to` is the right word
//      (it can be two words, such as "no immediate"). There must be exactly one word a careful reader would change.
//   3. `note` is what the reporter knows. It must make the right answer provable without giving the word away.
//   4. `why` is one or two sentences shown after the choice. `url` is the story, `q` the question on the link.
//   5. Do not put a false claim about a named person or company into a draft if it could be screenshotted as fact.
//   6. Add the edition to the END of EDITIONS, so the numbers already played do not move. Editions repeat in order
//      once they run out, so the list needs topping up.
//
// Uses the PENALTY_KV binding, if present, for today's scores only. Choices are not stored.

const START = '2026-12-13';        // edition #1. Change this to the day the game goes live.

const EDITIONS = [
  { drafts: [
    { h: ['DeepSeek', 'secures', '$250bn', 'valuation', 'for', 'Shanghai', 'float,', 'sources', 'say'], x: 1, to: 'eyes',
      note: 'Two people told Reuters the lab is weighing that figure for a listing it hopes to file by February. Nothing has been filed and no price has been agreed.',
      why: 'A target is not a deal. The $250 billion is what DeepSeek is reported to be aiming for, not a valuation anyone has paid.',
      url: '/news/deepseek-250-billion-ipo/', q: 'What was DeepSeek worth in October?' },
    { h: ['Google', 'results', 'included', 'private', 'Claude', 'chats'], x: 3, to: 'shared',
      note: 'Every conversation that turned up in search was one whose owner had pressed “Create public link”. Chats nobody had shared stayed out of reach.',
      why: 'Nothing private was exposed. The chats that surfaced had been published by their owners, then found.',
      url: '/articles/claude-chats-google/', q: 'What does creating a public link actually do?' },
    { h: ['Pupils', 'with', 'a', 'plain', 'chatbot', 'scored', '48%', 'higher', 'in', 'exams'], x: 9, to: 'practice',
      note: 'The 48% lift was measured while pupils still had the chatbot. When it was taken away for the exam, the same pupils scored 17% lower than classmates who never had it.',
      why: 'Practice went up, learning did not. The headline number belongs to the practice sessions, not the exam.',
      url: '/articles/let-students-search/', q: 'What happened when the tutor gave hints instead?' }
  ] },
  { drafts: [
    { h: ['Anthropic', 'prices', 'its', 'IPO', 'at', '$83', 'a', 'share,', 'below', 'its', 'range'], x: 8, to: 'above',
      note: 'The range floated the week before was $70 to $78 a share. Demand outstripped supply.',
      why: '$83 is higher than the top of the $70 to $78 range, so the float priced above it.',
      url: '/news/anthropic-ipo-83-dollars-a-share/', q: 'What does $83 a share make the company worth?' },
    { h: ['DWP', 'confirms', 'cyber', 'attack', 'as', 'Universal', 'Credit', 'payments', 'go', 'offline'], x: 7, to: 'services',
      note: 'Claimants cannot sign in and new applications are down. Regular benefit and pension payments are still going out as normal.',
      why: 'The online services went dark. The money did not stop, which is the detail a claimant most needs to know.',
      url: '/news/dwp-confirms-cyber-attack/', q: 'Which services went down, and which kept working?' },
    { h: ['Jensen', 'Huang', 'said', '“I', 'do', 'not', 'recall”', '260', 'times', 'under', 'oath'], x: 7, to: '138',
      note: 'The committees counted 138 uses of “I do not recall” and 122 of “I don’t know”. Add them and you reach 260 non-answers.',
      why: '260 is the total of both phrases. “I do not recall” on its own was said 138 times.',
      url: '/news/huang-i-do-not-recall-138-times/', q: 'What was he being asked?' }
  ] },
  { drafts: [
    { h: ['Jensen', 'Huang', 'denies', 'Nvidia', 'chips', 'are', 'being', 'smuggled', 'into', 'China'], x: 2, to: 'admits',
      note: 'His words to senators: “Regretfully, I do believe that computers are being smuggled with our chips in it.” Nvidia had denied as much the year before.',
      why: 'The denial was last year’s line. In front of the Senate he said he believes it is happening.',
      url: '/news/huang-senate-nvidia-chips-smuggled-china/', q: 'What did investors make of it?' },
    { h: ['Microsoft', 'wants', 'a', 'law', 'letting', 'government', 'fund', 'frontier', 'AI', 'models'], x: 6, to: 'halt',
      note: 'The 65-page white paper asks for a US law giving government the power to delay or stop a model it judges too dangerous. No money is on offer.',
      why: 'Microsoft is asking for a brake, not a grant: the power to delay or halt the most advanced models.',
      url: '/news/microsoft-ai-slipping-beyond-our-control/', q: 'What else is in the 65 pages?' },
    { h: ['Nvidia', 'cuts', 'Jensen', 'Huang’s', 'salary', 'to', '$1', 'a', 'day'], x: 8, to: 'year',
      note: 'The filing sets his pay at one dollar through each year to fiscal 2028. That works out at about a quarter of a cent a day.',
      why: 'It is a dollar a year. A dollar a day would be a 365-fold pay rise on what the filing says.',
      url: '/news/nvidia-huang-1-dollar-salary/', q: 'What did he give up when he resigned?' }
  ] },
  { drafts: [
    { h: ['The', 'Dow', 'plunges', '1,587', 'points', 'as', 'AI', 'chip', 'fears', 'meet', 'the', 'Fed'], x: 7, to: 'funding',
      note: 'The trigger was money, not hardware: an Nvidia-backed builder paused a data centre while it looks for financing.',
      why: 'The worry is who pays for AI. The chips are available; the bank transfer is the bottleneck.',
      url: '/news/dow-falls-1587-points-ai-funding-fears-fed/', q: 'Who is struggling to raise the money?' },
    { h: ['Anthropic', 'lowers', 'its', 'own', '“catastrophic”', 'AI', 'risk', 'rating'], x: 1, to: 'raises',
      note: 'Two dials moved and both went the same way: one from “very low” to “low”, the other from “low” to “uncertain”.',
      why: 'Both ratings went up. The company is slowing down by choice because of it.',
      url: '/news/anthropic-raises-catastrophic-ai-risk-rating/', q: 'Which model moved the dials?' },
    { h: ['Washington', 'orders', 'an', 'emergency', 'shutoff', 'plan', 'for', 'rogue', 'AI'], x: 0, to: 'California',
      note: 'The executive order came from Gavin Newsom, the governor of California. Federal lawmakers are still arguing over whether to regulate AI at all.',
      why: 'This is a state order, not a federal one. California moved while Washington was still debating.',
      url: '/news/newsom-orders-emergency-shutoff-plan-rogue-ai/', q: 'What does the order actually set in motion?' }
  ] },
  { drafts: [
    { h: ['China’s', 'hackers', 'used', 'AI', 'to', 'breach', '80', 'US', 'government', 'websites', 'in', 'hours'], x: 0, to: 'Chinese-speaking',
      note: 'The security firm describes the attackers by the language they worked in. Nobody has blamed a government.',
      why: 'The language of the attackers is known. Who they work for is not, and the draft claimed more than the evidence.',
      url: '/news/ai-hackers-breach-80-us-government-websites/', q: 'How did one AI tool do the work of a team?' },
    { h: ['AI', 'attacks', 'knock', 'unemployment', 'portals', 'offline', 'in', 'at', 'least', '17', 'US', 'states'], x: 9, to: 'seven',
      note: 'A state official told the AP that attacks have hit unemployment systems in at least 17 states. At least seven of those pulled their portals offline.',
      why: 'Seventeen states were attacked. Seven took their portals down. The draft mixed the two numbers.',
      url: '/news/ai-attacks-unemployment-systems-17-states/', q: 'What do the attacks look like to a claimant?' },
    { h: ['Officials', 'see', 'immediate', 'threat', 'as', 'Congress', 'opens', 'AI', 'encryption', 'hearing'], x: 2, to: 'no immediate',
      note: 'The NSA calls the AI discoveries a “significant threat”. Officials also say there is no immediate, widespread one.',
      why: 'Significant is not the same as immediate. Officials were careful to say the second does not apply yet.',
      url: '/news/congress-ai-encryption-hearing-not-if-but-when/', q: 'Why was the hearing called “Not If, But When”?' }
  ] },
  { drafts: [
    { h: ['Nvidia', 'loses', 'about', '$280bn', 'in', 'a', 'week', 'as', 'its', 'quarterly', 'filing', 'is', 'delayed'], x: 6, to: 'day',
      note: 'The shares fell about 7.8% on 4 December. The whole sum went between one opening bell and the closing bell that followed it.',
      why: 'It took one trading session, not five. The speed is what showed how much of the AI boom rests on confidence.',
      url: '/news/nvidia-loses-280-billion-in-a-day/', q: 'What set the fall off?' },
    { h: ['Google', 'to', 'pay', '$1bn', 'over', 'offering', 'Gemini', 'to', 'under-18s', 'without', 'parents’', 'consent'], x: 8, to: 'under-13s',
      note: 'The US children’s privacy law at the centre of the case protects children who have not yet reached their teens.',
      why: 'The law covers children under 13. Below that age a company needs a parent’s consent first.',
      url: '/news/google-pays-1-billion-schools-switch-off-ai/', q: 'What can schools and parents now switch off?' },
    { h: ['Apple', 'outsources', 'Siri’s', 'brain', 'to', 'Microsoft', 'for', 'roughly', '$1bn', 'a', 'year'], x: 5, to: 'Google',
      note: 'The model Apple licensed to sit under the rebuilt Siri is a custom version of Gemini.',
      why: 'Gemini is Google’s model, so the cheque goes to Google.',
      url: '/articles/009_siri_but_make_it_gemini/', q: 'What does Apple get for the money?' }
  ] },
  { drafts: [
    { h: ['Finland’s', 'president', 'tells', 'the', 'G20', 'an', 'AI', 'catastrophe', 'is', 'coming', 'within', 'six', 'years'], x: 12, to: 'months',
      note: 'He spoke in Miami on 14 December 2026 and put the deadline before the summer of 2027.',
      why: 'Six months, not six years. A head of state put a near date on it, which is why it made news.',
      url: '/news/finland-s-president-tells-the-g20-an-ai-catastrophe/', q: 'What form did he say it could take?' },
    { h: ['Westpac', 'may', 'hand', 'work', 'from', 'its', '12,000', 'local', 'IT', 'contractors', 'to', 'AI', 'agents'], x: 7, to: 'offshore',
      note: 'The 12,000 are supplied by firms including Infosys, TCS and Genpact. A further 5,000 or so contractors work in Australia.',
      why: 'The 12,000 are overseas. The bank says AI makes it economical to bring some of that work home.',
      url: '/news/westpac-ai-agents-12000-offshore-contractors/', q: 'Why is that a warning sign for Bengaluru?' },
    { h: ['AI', 'competency', 'pyramid', 'puts', '95%', 'of', 'UK', 'computer', 'users', 'at', 'the', 'top'], x: 11, to: 'bottom',
      note: 'There are 14 levels. Everything above Level 4 combined adds up to less than 5% of people.',
      why: 'A pyramid is widest at the base, and so is this one: 95% sit in the lowest four levels.',
      url: '/articles/ai-competency-pyramid/', q: 'Which jump up costs nothing?' }
  ] },
  { drafts: [
    { h: ['Nvidia', 'halts', 'China', 'shipments', 'of', 'six', 'chips', 'it', 'is', 'allowed', 'to', 'sell', 'there'], x: 5, to: 'four',
      note: 'The sources named the L20, the RTX Pro 5000 and the RTX Pro 6000D, and said there was one more.',
      why: 'Three named and one more makes four. All of them were legal to sell, which is what makes the pause striking.',
      url: '/news/nvidia-halts-china-shipments-of-chips-it-is-allowed/', q: 'Which chips, and who had ordered them?' },
    { h: ['Six', 'US', 'states', 'sue', 'OpenAI,', 'Anthropic,', 'Google', 'and', 'Meta', 'to', 'pause', 'their', 'next', 'AI'], x: 0, to: 'Four',
      note: 'The attorneys general of Rhode Island, New Mexico, Kentucky and New Hampshire filed together.',
      why: 'Count the states in the filing: there are four, two with Democratic attorneys general and two with Republican.',
      url: '/news/four-states-sue-openai-anthropic-google-meta/', q: 'What are the states asking the court to do?' },
    { h: ['AI', 'cuts', 'the', 'cost', 'of', 'one', 'scientific', 'guess', 'from', '$10,000', 'to', 'about', '$1,500'], x: 12, to: '$150',
      note: 'Before, one guess cost about the price of a second-hand Fiesta. Now it costs roughly one sixty-sixth of that.',
      why: 'About $150. The fall is the point: what would you try if trying were nearly free?',
      url: '/articles/look-at-the-receipt/', q: 'What did the AI actually discover?' }
  ] },
  { drafts: [
    { h: ['FAA', 'switched', 'its', 'routing', 'AI', 'on', 'nationwide', 'in', 'September'], x: 8, to: 'November',
      note: 'It began in a limited mode around Washington, D.C. on 21 September. The national rollout came 50 days later.',
      why: 'September was the limited start. Count 50 days on and you reach 10 November.',
      url: '/news/faa-whistleblower-ai-planes-crash/', q: 'What does the whistleblower say is going wrong?' },
    { h: ['Nvidia', 'shares', 'fell', 'about', '4%', 'at', 'the', 'close', 'after', 'Huang’s', 'Senate', 'testimony'], x: 7, to: 'open',
      note: 'The drop came as trading began. Some of the loss was recovered during the day.',
      why: 'The 4% fall was at the open. By the close the shares had won part of it back.',
      url: '/news/huang-senate-nvidia-chips-smuggled-china/', q: 'What did he tell the senators?' },
    { h: ['AI', 'did', 'what', 'World', 'Book', 'Day', 'couldn’t:', 'it', 'got', 'British', 'adults', 'writing', 'again'], x: 11, to: 'reading',
      note: 'The sums in the piece are done at 238 words a minute, which is a speed for taking words in, not for putting them down.',
      why: 'The claim is about reading. The catch is that the heaviest users are skimming and editing, not reading.',
      url: '/articles/ai-got-britain-reading-again/', q: 'Why do the numbers not add up?' }
  ] },
  { drafts: [
    { h: ['DeepSeek', 'trains', 'its', 'new', 'AI', 'on', 'Nvidia', 'and', 'Huawei', 'chips,', 'and', 'explains', 'how'], x: 11, to: 'won’t say',
      note: 'The lab has not said which Nvidia chips it used, how it got them, or how the work was split between the two makers.',
      why: 'The silence is the story. US rules bar Nvidia’s most advanced chips from China.',
      url: '/news/deepseek-trains-its-new-ai-on-nvidia-and-huawei/', q: 'Why does it matter which chips?' },
    { h: ['Google’s', '$1bn', 'settlement', 'beats', 'TikTok’s', 'record', 'of', '$170', 'million'], x: 7, to: '$400',
      note: 'TikTok settled in August 2026. The smaller figure belongs to Google’s own YouTube settlement in 2019.',
      why: '$170 million was YouTube in 2019. The record Google broke was TikTok’s $400 million.',
      url: '/news/google-pays-1-billion-schools-switch-off-ai/', q: 'What was the settlement for?' },
    { h: ['US', 'railroads', 'hit', '6%', 'of', 'GDP', 'in', '1870.', 'AI', 'spending', 'is', 'at', '16%'], x: 12, to: '1.6%',
      note: 'The Victorians out-spent us by nearly four to one, as a share of the economy.',
      why: 'AI infrastructure spending was about 1.6% of US GDP in 2024. The railway record still stands.',
      url: '/articles/ai-vs-industrial-revolution/', q: 'Which record has AI actually broken?' }
  ] },
  { drafts: [
    { h: ['Huang', 'faces', 'Congress', 'for', 'the', 'third', 'time', 'in', '10', 'weeks'], x: 9, to: 'days',
      note: 'All three appearances fell inside a single fortnight. The third was a classified hearing of nearly three hours.',
      why: 'Three appearances in 10 days, not 10 weeks. The pace is the pressure.',
      url: '/news/huang-hearing-counterintelligence-catastrophe/', q: 'What did lawmakers say afterwards?' },
    { h: ['Westpac', 'says', 'tasks', 'that', 'needed', '10', 'to', '12', 'people', 'now', 'need', 'one'], x: 11, to: 'three',
      note: 'The finance chief told staff the team shrinks to roughly a quarter of its old size, not to a single person.',
      why: 'Three, not one. The claim was smaller teams, not no teams.',
      url: '/news/westpac-ai-agents-12000-offshore-contractors/', q: 'How many contractor roles will go?' },
    { h: ['Moonshot', 'AI', 'sells', 'Kimi', 'K3,', 'the', 'biggest', 'open', 'model', 'ever'], x: 2, to: 'gives away',
      note: 'The issue about it is called “The free one that scared the expensive ones”.',
      why: 'There is no price. The lab released its best model for anyone to download.',
      url: '/articles/kimi-k3-open-vs-frontier/', q: 'What does “open” actually mean?' }
  ] },
  { drafts: [
    { h: ['Amodei', 'says', 'he', 'grew', 'concerned', 'about', 'AI', 'threats', 'ten', 'months', 'ago'], x: 9, to: 'years',
      note: 'He told 60 Minutes the worry goes back about a decade.',
      why: 'About ten years, not ten months. His point was that he saw it coming and is still surprised it arrived.',
      url: '/news/amodei-ai-threats-actually-happening/', q: 'What does he say is actually happening?' },
    { h: ['Chinese', 'firms', 'had', 'ordered', 'over', '3', 'million', 'Nvidia', 'cards', 'worth', '$35', 'million'], x: 11, to: 'billion',
      note: 'ByteDance, Alibaba and Tencent placed the order. Divide the bill by the cards and each one comes to more than $10,000.',
      why: '$35 billion. At $35 million, each card would have cost about $12.',
      url: '/news/nvidia-halts-china-shipments-of-chips-it-is-allowed/', q: 'Why did Nvidia stop shipping?' },
    { h: ['UK', 'graduate', 'job', 'adverts', 'fall', '24%', 'in', 'a', 'year'], x: 5, to: '42%',
      note: 'Across the whole country in May 2026 there were 8,398 graduate adverts. More than four in every ten had gone in twelve months.',
      why: 'Down 42%. British firms did not announce cuts, they simply stopped hiring at the bottom of the ladder.',
      url: '/articles/payroll-into-compute/', q: 'Did the AI layoffs ever pay off?' }
  ] },
  { drafts: [
    { h: ['Four', 'states', 'ask', 'Congress', 'to', 'halt', 'new', 'high-risk', 'AI', 'until', 'it', 'is', 'shown', 'safe'], x: 3, to: 'a court',
      note: 'The filing went to a federal court in Rhode Island and asks for a fast preliminary injunction.',
      why: 'This is the first attempt to get a judge, not lawmakers, to apply the brake.',
      url: '/news/four-states-sue-openai-anthropic-google-meta/', q: 'Which companies are named?' },
    { h: ['Burnham', 'wants', 'a', 'global', 'AI', 'pact', 'signed', 'at', 'next', 'year’s', 'G20', 'in', 'London'], x: 12, to: 'Manchester',
      note: 'Britain hosts next year’s summit, and not in the capital. It goes to the north west of England.',
      why: 'The next G20 is in Manchester, and that is where he wants the pact signed.',
      url: '/news/finland-s-president-tells-the-g20-an-ai-catastrophe/', q: 'What did the other leaders say about AI?' },
    { h: ['Why', 'Britain', 'ranks', 'low', 'for', 'AI', 'startups', 'and', 'owns', 'little'], x: 3, to: 'high',
      note: 'On the league table Britain is second in the world, with London third among cities. The trouble is who holds the title deeds.',
      why: 'Britain ranks high. The piece calls it the Wimbledon trap: a great venue, with the winners owned elsewhere.',
      url: '/articles/the-cloud-has-postcodes/', q: 'What are the four models of AI power?' }
  ] },
  { drafts: [
    { h: ['Huang’s', 'interview', 'with', 'two', 'House', 'committees', 'ran', '11', 'to', '12', 'minutes'], x: 10, to: 'hours',
      note: 'It produced 260 non-answers. At one every three minutes or so, that fills most of a working day.',
      why: 'Eleven to twelve hours. Nobody says “I do not recall” 138 times in a quarter of an hour.',
      url: '/news/huang-i-do-not-recall-138-times/', q: 'What was he being asked?' },
    { h: ['DeepSeek', 'releases', 'new', 'model', 'three', 'days', 'after', 'Commerce', 'Secretary', 'testifies'], x: 6, to: 'before',
      note: 'The model came out on 14 December. The hearing on export controls, under oath, was still to come.',
      why: 'The release landed three days before the hearing, which sharpened the questions about where the chips came from.',
      url: '/news/deepseek-trains-its-new-ai-on-nvidia-and-huawei/', q: 'What has DeepSeek not said?' },
    { h: ['A', 'compliance', 'job', 'that', 'took', 'days', 'now', 'takes', 'hours', 'with', 'a', 'reusable', 'skill'], x: 8, to: 'minutes',
      note: 'Teaching the skill its rules took 30 to 60 minutes, once. Each run since has been shorter than a tea break.',
      why: 'Days became minutes. The skill carries the rules, so the job is never explained twice.',
      url: '/case-studies/teach-it-once/', q: 'What is the difference between a prompt and a skill?' }
  ] },
  { drafts: [
    { h: ['Microsoft', 'paper', 'calls', 'for', 'a', 'US', 'AI', 'law', 'in', 'the', 'second', 'half', 'of', '2027'], x: 10, to: 'first',
      note: 'Brad Smith’s 65-page white paper wants the law passed before July 2027.',
      why: 'The ask is for the first half of 2027. The paper is called AI Safety Can’t Wait.',
      url: '/news/microsoft-ai-slipping-beyond-our-control/', q: 'What would the law let government do?' },
    { h: ['Hackers', 'using', 'AI', 'breach', '80', 'US', 'sites,', 'including', 'seven', 'state', 'agencies'], x: 9, to: 'federal',
      note: 'The count was seven bodies at national level, 10 at state level and 45 municipal ones.',
      why: 'Seven federal agencies, three of them with national security responsibilities. The state figure was 10.',
      url: '/news/ai-hackers-breach-80-us-government-websites/', q: 'How fast did it happen?' },
    { h: ['Claude’s', 'new', 'text', 'watermark', 'is', 'visible', 'to', 'every', 'reader'], x: 5, to: 'invisible',
      note: 'You cannot see it on the page. Only a detector can find it.',
      why: 'The text mark is invisible. It records that a model produced the words, not who the author is.',
      url: '/articles/claude-text-watermark-debate/', q: 'Who does the watermark actually catch?' }
  ] },
  { drafts: [
    { h: ['Huang', 'gave', 'up', 'about', '$189m', 'in', 'unvested', 'shares', 'on', 'his', 'return'], x: 10, to: 'resignation',
      note: 'The shares went on 11 November. The board brought him back on 23 November.',
      why: 'He forfeited them when he resigned. He returned twelve days later on a salary of $1 a year.',
      url: '/news/nvidia-huang-1-dollar-salary/', q: 'What does a $1 salary signal?' },
    { h: ['DeepSeek’s', '$250bn', 'target', 'would', 'nearly', 'double', 'its', 'October', 'valuation'], x: 5, to: 'triple',
      note: 'In October the lab was valued at roughly $90 billion.',
      why: '$250 billion is nearly three times $90 billion, not twice.',
      url: '/news/deepseek-250-billion-ipo/', q: 'When does it hope to file?' },
    { h: ['More', 'than', '50', 'Google', 'staff', 'ask', 'to', 'let', 'schools', 'keep', 'Search', 'without', 'AI', 'answers'], x: 2, to: '500',
      note: 'The petition to their own bosses drew signatures in the hundreds.',
      why: 'More than 500 staff signed. They want a switch that turns the AI answers off and keeps Search.',
      url: '/articles/let-students-search/', q: 'What does it mean for UK schools?' }
  ] },
  { drafts: [
    { h: ['Anthropic', 'delays', 'training', 'its', 'next', 'frontier', 'model', 'until', 'June', 'at', 'the', 'earliest'], x: 8, to: 'January',
      note: 'The wait is a matter of weeks, not seasons. Pretraining can begin in the new year.',
      why: 'January at the earliest. The company is slowing down by choice while it moves more staff onto safety work.',
      url: '/news/anthropic-raises-catastrophic-ai-risk-rating/', q: 'What made it raise its own risk rating?' },
    { h: ['AI', 'attacks', 'bring', 'a', 'spike', 'in', 'benefit', 'claims', 'filed', 'in', 'the', 'names', 'of', 'retired', 'people'], x: 13, to: 'dead',
      note: 'The people named on the claims could not have filed them. They are no longer living.',
      why: 'The claims were in the names of dead people, alongside odd changes to claimants’ email and bank details.',
      url: '/news/ai-attacks-unemployment-systems-17-states/', q: 'How many states have been hit?' },
    { h: ['A', 'HubSpot', 'expert', 'built', 'a', 'live', 'results', 'warehouse', 'by', 'pasting', 'screenshots', 'into', 'an', 'AI'], x: 2, to: 'beginner',
      note: 'Before this build, the person who made it had never opened HubSpot.',
      why: 'A complete beginner built it. That is the point of the case study.',
      url: '/case-studies/screenshot-paste-build/', q: 'How do you build with a tool you have never used?' }
  ] },
  { drafts: [
    { h: ['California', 'order', 'targets', 'AI', 'that', 'builds', 'worse', 'versions', 'of', 'itself'], x: 6, to: 'better',
      note: 'The order’s own term for it is recursive self-improvement.',
      why: 'Improvement means better. The worry is an AI that keeps upgrading itself faster than anyone can check.',
      url: '/news/newsom-orders-emergency-shutoff-plan-rogue-ai/', q: 'What must developers disclose?' },
    { h: ['Nvidia', 'shares', 'rise', '5.5%', 'as', 'it', 'keeps', 'ownership', 'of', 'its', 'cloud', 'servers'], x: 2, to: 'fall',
      note: 'Gartner says the change could touch $5 billion to $7 billion of a quarter’s revenue. Investors did not welcome it on 10 December.',
      why: 'The shares fell 5.5% that day. Keeping the servers on its own books changes how the revenue is counted.',
      url: '/news/huang-hearing-counterintelligence-catastrophe/', q: 'Why is Nvidia keeping the servers?' },
    { h: ['Engineers', 'who', 'reviewed', 'the', 'vibe', 'coded', 'tool', 'said', 'scrap', 'the', 'core'], x: 8, to: 'keep',
      note: 'Their verdict was to build the plumbing around what already worked.',
      why: 'Keep the core, build the plumbing. A working app is not yet a shippable one, but it was worth saving.',
      url: '/case-studies/working-is-not-shipped/', q: 'What can a demo not tell you?' }
  ] },
  { drafts: [
    { h: ['Anthropic', 'float', 'values', 'the', 'company', 'behind', 'Claude', 'at', '$1.4', 'billion'], x: 9, to: 'trillion',
      note: 'At $83 a share the company is worth more than a thousand billion dollars.',
      why: 'North of $1.4 trillion. A private valuation became a public one from the first trade.',
      url: '/news/anthropic-ipo-83-dollars-a-share/', q: 'How did $83 compare with the range?' },
    { h: ['Firms', 'that', 'rent', 'out', 'AI', 'computing', 'rose', 'hardest', 'as', 'the', 'Dow', 'plunged'], x: 6, to: 'fell',
      note: 'CoreWeave and Nebius led the losers on a day the index lost 3.13%.',
      why: 'They fell hardest. The worry had moved to who pays for AI, and these firms carry the bills.',
      url: '/news/dow-falls-1587-points-ai-funding-fears-fed/', q: 'Why did the Dow fall 1,587 points?' },
    { h: ['British', 'professionals', 'write', 'AI', 'prompts', 'like', 'angry', 'emails'], x: 6, to: 'apologetic',
      note: 'The typical British prompt opens by saying sorry for existing, then asks a favour phrased as a question.',
      why: 'Apologetic, not angry. The AI does not care about please and thank you, and the manners cost tokens.',
      url: '/articles/A-British-Prompt/', q: 'Does being polite to an AI change what you get back?' }
  ] }
];

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow, noarchive' }
});
const ukDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
const editionToday = () => Math.max(1, Math.round((Date.parse(ukDay() + 'T12:00:00Z') - Date.parse(START + 'T12:00:00Z')) / 864e5) + 1);
const editionFor = (n) => EDITIONS[(((n - 1) % EDITIONS.length) + EDITIONS.length) % EDITIONS.length];
const whole = (v) => Math.floor(Number(v));

// Today's scores for this edition (0 to 3), so a player can see how they did against everyone else.
async function rank(env, n, score, count) {
  const kv = env.PENALTY_KV;
  if (!kv) return null;
  try {
    const key = `sp:s:${ukDay()}:${n}`;
    const all = JSON.parse((await kv.get(key)) || '[]');
    const below = all.filter((s) => s < score).length, level = all.filter((s) => s === score).length;
    if (count) await kv.put(key, JSON.stringify(all.concat(score).slice(-5000)), { expirationTtl: 60 * 60 * 48 });
    return { others: all.length, beat: all.length ? Math.round((100 * (below + level / 2)) / all.length) : null };
  } catch { return null; }
}

export async function onRequestGet({ request }) {
  const today = editionToday();
  const n = Math.max(1, whole(new URL(request.url).searchParams.get('n')) || today);
  const e = editionFor(n);
  return json({ n, today, editions: EDITIONS.length, drafts: e.drafts.map((d) => ({ h: d.h, note: d.note })) });
}

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch { return json({ error: 'bad_request' }, 400); }
  const n = Math.max(1, whole(body && body.n) || editionToday());
  const e = editionFor(n);

  if (body && body.done) {
    const score = Math.max(0, Math.min(e.drafts.length, whole(body.score) || 0));
    return json({ n, standing: await rank(env, n, score, !body.replay && n === editionToday()) });
  }

  const d = whole(body && body.d), t = whole(body && body.t);
  const draft = e.drafts[d];
  if (!draft || !(t >= 0 && t < draft.h.length)) return json({ error: 'bad_request' }, 400);
  return json({ n, d, ok: t === draft.x, x: draft.x, to: draft.to, why: draft.why, url: draft.url, q: draft.q });
}

export function onRequest() {
  return json({ error: 'method_not_allowed' }, 405);
}

export const _editions = EDITIONS;   // for the checks in scripts/daily-check.mjs
