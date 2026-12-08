export type InlineSegment =
  | { type: 'text'; value: string }
  | { type: 'bold'; value: string }
  | { type: 'italic'; value: string }
  | { type: 'code'; value: string };

export type MessageBlock =
  | { type: 'heading'; level: 1 | 2 | 3; segments: InlineSegment[] }
  | { type: 'paragraph'; segments: InlineSegment[] }
  | { type: 'bullet'; indent: number; segments: InlineSegment[] }
  | { type: 'numbered'; index: string; segments: InlineSegment[] }
  | { type: 'divider' };

export function sanitizeLatexSymbols(input: string): string {
  return input
    .replace(/\$\\rightarrow\$/g, '→')
    .replace(/\$\\leftarrow\$/g, '←')
    .replace(/\$\\leftrightarrow\$/g, '↔')
    .replace(/\$\\Rightarrow\$/g, '⇒')
    .replace(/\$\\approx\$/g, '≈')
    .replace(/\$\\neq\$/g, '≠')
    .replace(/\$\\leq\$/g, '≤')
    .replace(/\$\\geq\$/g, '≥')
    .replace(/\$\\times\$/g, '×')
    .replace(/\$\\cdot\$/g, '·')
    .replace(/\\rightarrow/g, '→')
    .replace(/\\leftarrow/g, '←')
    .replace(/\\leftrightarrow/g, '↔')
    .replace(/\\Rightarrow/g, '⇒')
    .replace(/\$([^$\n]{1,60})\$/g, '$1');
}

export function parseInlineSegments(raw: string): InlineSegment[] {
  const text = sanitizeLatexSymbols(raw);
  const segments: InlineSegment[] = [];
  const pattern = /(\*\*[^*\n]+?\*\*|`[^`\n]+?`|\*[^*\n]+?\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      segments.push({ type: 'bold', value: token.slice(2, -2) });
    } else if (token.startsWith('`') && token.endsWith('`')) {
      segments.push({ type: 'code', value: token.slice(1, -1) });
    } else if (token.startsWith('*') && token.endsWith('*')) {
      segments.push({ type: 'italic', value: token.slice(1, -1) });
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return segments.length > 0 ? segments : [{ type: 'text', value: text }];
}

export function parseMessageBlocks(markdown: string): MessageBlock[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: MessageBlock[] = [];
  let paragraphBuffer: string[] = [];

  const flushParagraph = () => {
    if (paragraphBuffer.length > 0) {
      const joined = paragraphBuffer.join('\n').trim();
      if (joined) {
        blocks.push({ type: 'paragraph', segments: parseInlineSegments(joined) });
      }
      paragraphBuffer = [];
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (!trimmed) {
      flushParagraph();
      continue;
    }

    if (/^[-_*]{3,}$/.test(trimmed)) {
      flushParagraph();
      if (blocks.length > 0 && blocks[blocks.length - 1].type !== 'divider') {
        blocks.push({ type: 'divider' });
      }
      continue;
    }

    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      flushParagraph();
      const level = Math.min(3, headingMatch[1].length) as 1 | 2 | 3;
      blocks.push({ type: 'heading', level, segments: parseInlineSegments(headingMatch[2]) });
      continue;
    }

    const bulletMatch = /^(\s*)[*-]\s+(.+)$/.exec(rawLine);
    if (bulletMatch) {
      flushParagraph();
      const indent = bulletMatch[1].length >= 2 ? 1 : 0;
      blocks.push({ type: 'bullet', indent, segments: parseInlineSegments(bulletMatch[2]) });
      continue;
    }

    const numberedMatch = /^(\s*)(\d+)[.)]\s+(.+)$/.exec(rawLine);
    if (numberedMatch) {
      flushParagraph();
      blocks.push({
        type: 'numbered',
        index: numberedMatch[2],
        segments: parseInlineSegments(numberedMatch[3]),
      });
      continue;
    }

    paragraphBuffer.push(trimmed);
  }

  flushParagraph();

  if (blocks.length > 0 && blocks[blocks.length - 1].type === 'divider') {
    blocks.pop();
  }

  return blocks;
}
