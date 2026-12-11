import * as cheerio from 'cheerio';
import type { MitClass } from '../../badges/types';

export interface RawBlock {
  id: string;          // number with [J] stripped (may be a range "11.S950-11.S957")
  title: string;
  deptName: string;
  sameAs: string[];    // raw numbers from "Same subject as" (J suffix not yet resolved)
  cls: Omit<MitClass, 'aliases'>;
}

const NUM_RE = /\b([0-9]{1,2}[A-Z]?|[A-Z]{2,4})\.[A-Z0-9]{1,5}(?:\[J\]|J)?\b/g;

export function deptOf(id: string): string {
  return id.split('.')[0];
}

export function firstSentence(text: string, max = 140): string {
  const t = text.replace(/\s+/g, ' ').trim();
  const m = /^(.+?[.!?])(\s|$)/.exec(t);
  let s = m ? m[1] : t;
  if (s.length > max) s = s.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
  return s;
}

export function pageDeptName($: cheerio.CheerioAPI): string {
  return $('h1').first().text().replace(/\s*\(Course [^)]*\)\s*$/, '').replace(/\s+/g, ' ').trim();
}

export function parseTerms(text: string) {
  const t = text.replace(/\s+/g, ' ');
  // Only look at the parenthesized offering groups.
  const groups = [...t.matchAll(/\b[UG] \(([^)]*)\)/g)].map((m) => m[1]).join(' ');
  return {
    level: (/\b([UG]) \(/.exec(t)?.[1] ?? null) as 'U' | 'G' | null,
    terms: {
      fall: /\bFall\b/.test(groups),
      spring: /\bSpring\b/.test(groups),
      iap: /\bIAP\b/.test(groups),
      summer: /\bSummer\b/.test(groups),
    },
    halfTerm: /half of term/i.test(groups),
    notOffered: /Not offered/i.test(t),
  };
}

const GIR_MAP: [RegExp, string][] = [
  [/^CALC I$/, 'CALC I'], [/^CALC II$/, 'CALC II'],
  [/^PHYS(ICS)? I$/, 'PHYS I'], [/^PHYS(ICS)? II$/, 'PHYS II'],
  [/^CHEM(ISTRY)?$/, 'CHEM'], [/^BIOL(OGY)?$/, 'BIOL'],
  [/^REST$/, 'REST'], [/^Institute LAB$/i, 'LAB'], [/^Partial Lab$/i, 'Partial Lab'],
];

export function parseHours(text: string) {
  const t = text.replace(/\s+/g, ' ').trim();
  const m = /(\d+)-(\d+)-(\d+) units/.exec(t);
  const units = m ? { lec: +m[1], lab: +m[2], prep: +m[3] } : null;
  const unitsArranged = /Units arranged/i.test(t);
  const pdf = /\[P\/D\/F\]/.test(t);
  const after = t.replace(/^.*?units(\s*arranged)?(\s*\[P\/D\/F\])?\.?\s*/i, '');
  const tokens = after.split(/[;,]/).map((s) => s.trim()).filter(Boolean);
  let gir: string | null = null;
  let hass: MitClass['hass'] = null;
  let ci: MitClass['ci'] = null;
  for (const tok of tokens) {
    const g = GIR_MAP.find(([re]) => re.test(tok));
    if (g && !gir) gir = g[1];
    const h = /^HASS-([HASE])$/.exec(tok);
    if (h && !hass) hass = h[1] as MitClass['hass'];
    if (tok === 'CI-HW') ci = 'CI-HW';
    else if (tok === 'CI-H' && !ci) ci = 'CI-H';
  }
  return { units, unitsArranged, pdf, gir, hass, ci };
}

export function parsePrereq(text: string, linkTitles: string[]) {
  const body = text.replace(/\s+/g, ' ').replace(/^\s*Prereq:\s*/i, '').trim();
  const nums = new Set<string>();
  for (const t of linkTitles) nums.add(t.replace(/\[J\]$/, ''));
  for (const m of body.matchAll(NUM_RE)) nums.add(m[0].replace(/(\[J\]|J)$/, ''));
  return {
    prereqNone: /^None\.?$/i.test(body),
    prereqPermissionOnly: /^permission of instructor\.?$/i.test(body),
    prereqCount: nums.size,
  };
}

export function parseBlock($: cheerio.CheerioAPI, el: any, deptName: string): RawBlock | null {
  const b = $(el);
  const head = b.find('h4.courseblocktitle strong').first().text().replace(/\s+/g, ' ').trim();
  // Number may be a range or list: "11.S950-11.S957", "17.954-17.958, 17.960".
  const NUM = '[A-Z0-9]+\\.[A-Z0-9]+(?:\\[J\\])?';
  const hm = new RegExp(`^(${NUM}(?:\\s*[-,]\\s*${NUM})*)\\s+(.*)$`).exec(head) ?? /^(\S+)\s+(.*)$/.exec(head);
  if (!hm) return null;
  const id = hm[1].replace(/\[J\]/g, '').replace(/\s*,\s*/g, ', ').replace(/\s*-\s*/g, '-');
  const title = hm[2].trim();
  const extra = b.find('p.courseblockextra');
  const clusterEl = extra.find('.courseblockcluster');
  const clusterHtml = (clusterEl.html() ?? '').split(/<br\s*\/?>/i);
  const sameAs: string[] = [];
  let meetsWith = false;
  for (const part of clusterHtml) {
    const text = cheerio.load(`<p>${part}</p>`)('p').text().replace(/\s+/g, ' ');
    if (/Same subject as/i.test(text)) {
      for (const m of text.matchAll(NUM_RE)) sameAs.push(m[0].replace(/\[J\]$/, ''));
    }
    if (/Subject meets with/i.test(text)) meetsWith = true;
  }
  const allText = b.text().replace(/\s+/g, ' ');
  const prereqEl = extra.find('.courseblockprereq');
  const linkTitles = prereqEl.find('a').map((_, a) => $(a).attr('title') ?? '').get().filter(Boolean);
  const termsText = extra.find('.courseblockterms').html()?.replace(/<br\s*\/?>/gi, ' ') ?? '';
  const terms = parseTerms(cheerio.load(`<p>${termsText}</p>`)('p').text());
  const hours = parseHours(extra.find('.courseblockhours').text());
  const prereq = prereqEl.length
    ? parsePrereq(prereqEl.text(), linkTitles)
    : { prereqNone: true, prereqPermissionOnly: false, prereqCount: 0 };
  const descText = b.find('p.courseblockdesc').text();
  const desc = firstSentence(descText);
  const descFull = descText.replace(/\s+/g, ' ').trim();
  return {
    id, title, deptName, sameAs,
    cls: {
      id, dept: deptOf(id), deptName, title, desc, descFull,
      ...terms, ...hours, ...prereq,
      meetsWith: meetsWith || /Subject meets with/i.test(extra.text()),
      creditExclusion: /Credit cannot also be received/i.test(allText),
      repeatable: /Can be repeated for credit/i.test(allText),
    },
  };
}

export function parseDeptPage(html: string): RawBlock[] {
  const $ = cheerio.load(html);
  const deptName = pageDeptName($);
  const out: RawBlock[] = [];
  $('div.courseblock').each((_, el) => {
    const r = parseBlock($, el, deptName);
    if (r) out.push(r);
  });
  return out;
}
