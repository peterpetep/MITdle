// Renders OG cards: a satori element tree → SVG → PNG (resvg). Fonts and emoji come from
// npm packages (@fontsource/*, @twemoji/svg), so rendering needs no network.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

const require = createRequire(import.meta.url);
const file = (spec: string) => readFileSync(require.resolve(spec));

type FontWeight = 400 | 500 | 600 | 700 | 800;
type Font = { name: string; data: Buffer; weight: FontWeight; style: 'normal' };
let fonts: Font[] | null = null;

function loadFonts(): Font[] {
  if (fonts) return fonts;
  const inter = (w: FontWeight): Font => ({
    name: 'Inter',
    data: file(`@fontsource/inter/files/inter-latin-${w}-normal.woff`),
    weight: w,
    style: 'normal',
  });
  const mono = (w: 400 | 700): Font => ({
    name: 'Space Mono',
    data: file(`@fontsource/space-mono/files/space-mono-latin-${w}-normal.woff`),
    weight: w,
    style: 'normal',
  });
  fonts = [inter(400), inter(500), inter(600), inter(700), inter(800), mono(400), mono(700)];
  return fonts;
}

/** Twemoji file name for an emoji: code points in hex, FE0F dropped unless it's a ZWJ sequence. */
export function twemojiName(emoji: string): string {
  const cps = [...emoji].map((ch) => ch.codePointAt(0)!);
  const keep = cps.includes(0x200d) ? cps : cps.filter((c) => c !== 0xfe0f);
  return keep.map((c) => c.toString(16)).join('-');
}

const emojiCache = new Map<string, string>();

function emojiDataUri(emoji: string): string {
  const hit = emojiCache.get(emoji);
  if (hit !== undefined) return hit;
  let uri = '';
  for (const name of [twemojiName(emoji), [...emoji].map((c) => c.codePointAt(0)!.toString(16)).join('-')]) {
    try {
      uri = `data:image/svg+xml;base64,${file(`@twemoji/svg/${name}.svg`).toString('base64')}`;
      break;
    } catch {
      // try the next spelling
    }
  }
  emojiCache.set(emoji, uri);
  return uri;
}

/** A satori node. Children are nodes, strings, or falsy (skipped). */
export interface Node {
  type: string;
  props: Record<string, unknown> & { style?: Record<string, unknown> };
}
type Child = Node | string | number | false | null | undefined;

/** Tiny hyperscript so the cards read like JSX without a JSX build step. */
export function h(type: string, style: Record<string, unknown> | null, ...children: Child[]): Node {
  const kids = children.filter((c): c is Node | string | number => c !== false && c !== null && c !== undefined);
  return {
    type,
    props: {
      style: { display: 'flex', ...(style ?? {}) },
      children: kids.length === 1 ? kids[0] : kids,
    },
  };
}

export function img(src: string, style: Record<string, unknown>): Node {
  return { type: 'img', props: { src, style } };
}

export async function renderPng(root: Node): Promise<Buffer> {
  const svg = await satori(root as Parameters<typeof satori>[0], {
    width: OG_WIDTH,
    height: OG_HEIGHT,
    fonts: loadFonts(),
    loadAdditionalAsset: async (code, segment) => (code === 'emoji' ? emojiDataUri(segment) : []),
  });
  return new Resvg(svg, { fitTo: { mode: 'width', value: OG_WIDTH } }).render().asPng();
}
