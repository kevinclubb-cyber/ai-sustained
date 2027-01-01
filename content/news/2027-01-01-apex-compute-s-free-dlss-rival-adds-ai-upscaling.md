---
title: Apex Compute claims its free DLSS rival is up to 30% faster than Nvidia's, but in one mode
headline: Free AI graphics tool takes on Nvidia's DLSS
seo_title: Apex Compute's free DLSS rival adds AI upscaling
slug: apex-compute-s-free-dlss-rival-adds-ai-upscaling
published: '2027-01-01T18:09:00Z'
automated: true
first_reported: Reported by Tom's Hardware, 1 Jan 2027, 14:00 GMT
hero: 30%
hero_label: the biggest speed lead Apex Compute claims over Nvidia's upscaler, seen in one mode only
deck: Chip startup Apex Compute has added two AI features to its free alternative to Nvidia's DLSS, which runs on Nvidia, AMD and Intel graphics cards.
card_deck: The claimed lead of up to 30% appears in one mode only, and no other upscaler mode shows more than 6%, Tom's Hardware reports.
impact: People who play PC games on Nvidia, AMD or Intel cards have another free option to try, but early users report mixed results on older cards.
description: Apex Compute has added AI upscaling to its free DLSS rival, but its claimed lead of up to 30% appears in one mode only, Tom's Hardware reports.
status: developing
single_source: true
topic: Nvidia
uk: false
facts:
- Apex Compute, a chip startup, has added AI upscaling and ray reconstruction to Apex Neural Rendering (ANR), its free alternative to Nvidia's DLSS, Tom's Hardware reports.
- Both features run on Nvidia, AMD and Intel graphics cards. Nvidia still officially limits DLSS to its own RTX cards.
- Apex claims its upscaler is up to 30% faster than Nvidia's. That gain appears only when the game already renders at native 4K, and no other mode shows more than a 6% lead.
- Apex's published numbers for the new features cover only one card, the RTX 5090. Early reports from users on GitHub include various poor results, according to Tom's Hardware.
- Apex put out version 0.2.1 less than 14 hours after launch, with speedups for AMD's RX 5000 and 6000 cards. A slowdown on Nvidia's RTX 20 series is still under investigation.
sources:
- name: 'Tom''s Hardware: Free DLSS rival brings AI upscaling and ray reconstruction to Nvidia, AMD, and Intel GPUs — claims up to 30% speed lead over Nvidia, but only at native 4K, 1 January 2027'
  url: https://www.tomshardware.com/pc-components/gpus/startups-free-dlss-rival-brings-ai-upscaling-and-ray-reconstruction-to-nvidia-amd-and-intel-gpus-claims-up-to-30-percent-speed-lead-over-nvidia-but-only-at-native-4k
why: Nvidia officially keeps DLSS for its own RTX cards, so a free tool that works across three makers' cards gives players another choice. The report also shows why a headline speed figure needs checking. The 30% claim comes from Apex's own timing of one step, in one mode, on one card. Other free options exist too, including Intel's XeSS, which also works on AMD and Nvidia cards.
explain:
- term: DLSS
  meaning: Nvidia's set of AI features for games. It is used to make games run faster or look sharper.
- term: Upscaling
  meaning: Drawing a game at a low resolution, then using AI to rebuild a sharper, full-size image. It is also called super resolution.
- term: Ray reconstruction
  meaning: An AI step that cleans up the speckled noise left by ray tracing, a way of drawing realistic light in games.
- term: Frame generation
  meaning: Using AI to create extra frames and place them between the ones the graphics card has drawn. This makes the frame rate higher.
next:
- Whether a major outlet tests the new upscaler and ray reconstruction independently.
- Whether Apex fixes the slowdown on Nvidia's RTX 20 series cards, which is under investigation.
- The release of ANR ReLight, an AI relighting feature that Apex has in development.
---

Apex Compute, a chip startup, has added two AI features to its free alternative to DLSS, Nvidia's software for improving game graphics. The tool, called Apex Neural Rendering or ANR, can now sharpen low-resolution images and clean up noise in lighting effects, Tom's Hardware reports. It runs on Nvidia, AMD and Intel cards, while Nvidia officially limits DLSS to its own RTX cards.

Apex claims its upscaler is up to 30% faster than Nvidia's, with better image quality. Tom's Hardware says the speed gain shows up in one mode only, where the AI smooths edges but does not enlarge the picture. In that mode ANR took 2.21 ms per frame and DLSS took 2.83 ms. In theory, that would take a game from 100 frames per second to roughly 107.

The comparison also used a version of DLSS that Nvidia does not use by default for that mode. The default is an older and lighter model, so Tom's Hardware says a test against it is needed for a proper comparison.

Early reports from users are mixed. An owner of an older RTX 2060 card reported 16–17 ms for the upscaler alone, when a game running at 60 frames per second has 16.7 ms for an entire frame. No major outlet has yet tested the new features independently in the way the tool's earlier frame generation feature was tested.
