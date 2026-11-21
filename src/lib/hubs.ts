import type { Hub, HubConfig } from '../db/schema';

// Colours tint the particles while that section is on screen. Headings may wrap a word in *asterisks* to get the italic accent.
export const DEFAULT_HUBS: Record<Hub, HubConfig> = {
  about: { name: 'About', color: '#5fd0e6', blurb: 'Most of great software is *invisible*.' },
  highlights: { name: 'Highlights', color: '#5fd0e6', blurb: 'Figures shown under the About text.' },
  work: { name: 'Experience', color: '#6fd39a', blurb: "Where I've been *trusted* with real systems." },
  projects: { name: 'Projects', color: '#e07aa8', blurb: 'Things I made, *shipped* and put out there.' },
  skills: { name: 'Skills', color: '#e6b455', blurb: 'A growing *universe* of tools.' },
  education: { name: 'Education', color: '#a98be6', blurb: 'Always *learning*.' },
  contact: { name: 'Contact', color: '#f0a870', blurb: "Have an idea? *Let's build it.*" },
};

/** Saved settings may predate a hub: fill the gaps from the defaults. */
export const withDefaults = (saved?: Partial<Record<Hub, HubConfig>> | null): Record<Hub, HubConfig> => ({ ...DEFAULT_HUBS, ...saved });

type Field = 'summary' | 'body' | 'url' | 'tags' | 'image';
// What each field means per hub (hints in the admin form), which fields the hub uses, and how it appears on the site.
export const HINTS: Record<Hub, { title: string; summary: string; url: string; tags: string; fields: Field[]; note: string }> = {
  about: { title: 'Internal label (not shown)', summary: 'Large lead sentence', url: 'Optional link', tags: 'Optional', fields: ['summary', 'body'], note: 'Each entry becomes a paragraph: the summary is the big lead line, the details are the text below it.' },
  highlights: { title: 'The figure, e.g. 35–50 or 500+', summary: 'Caption under the figure', url: '', tags: '', fields: ['summary'], note: 'Animated figures shown under the About text. Numbers count up; anything around them (+, –50) is kept.' },
  work: { title: 'Role, e.g. Software Engineer', summary: 'Company · Dates  (e.g. Acme · Jan 2025 → now)', url: 'Optional link', tags: 'Optional tags', fields: ['summary', 'body', 'url', 'tags'], note: 'An expandable row. In the details, ### Heading starts a project, > quote is its one-line gist, bullets are the work, and `code` words become tags.' },
  projects: { title: 'Project name', summary: 'One-line pitch', url: 'Live / repo link', tags: 'Tech stack, comma separated', fields: ['summary', 'body', 'url', 'tags', 'image'], note: 'A card with pitch, details, tech tags and an Open button.' },
  skills: { title: 'Skill group, e.g. Backend', summary: 'One-line description', url: '', tags: 'The skills in this group, comma separated', fields: ['summary', 'tags'], note: 'A card per group; every tag also scrolls in the big banner.' },
  education: { title: 'Big figure, e.g. 9.54 or 2023', summary: 'Heading, e.g. BTech, Computer Science', url: '', tags: '', fields: ['summary', 'body'], note: 'A tile with a large figure, a heading and a line of detail.' },
  contact: { title: 'Label, e.g. Email', summary: 'Display text, e.g. you@site.com', url: 'mailto:… or https://…', tags: '', fields: ['summary', 'url'], note: 'The mailto entry becomes the big link; the others become buttons.' },
};
