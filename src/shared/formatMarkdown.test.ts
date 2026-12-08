import test from 'node:test';
import assert from 'node:assert/strict';
import { parseInlineSegments, parseMessageBlocks, sanitizeLatexSymbols } from './formatMarkdown.ts';

test('sanitizeLatexSymbols converts common LaTeX arrows and symbols to readable text', () => {
  assert.equal(
    sanitizeLatexSymbols('*profesora* $\\rightarrow$ *docente*'),
    '*profesora* → *docente*'
  );
  assert.equal(sanitizeLatexSymbols('a $\\approx$ b'), 'a ≈ b');
});

test('parseInlineSegments parses bold, italic, and inline code without raw markers', () => {
  const segs = parseInlineSegments('Hay **apuntes de Lengua** sobre *el texto* y `cohesión`.');
  assert.deepEqual(segs, [
    { type: 'text', value: 'Hay ' },
    { type: 'bold', value: 'apuntes de Lengua' },
    { type: 'text', value: ' sobre ' },
    { type: 'italic', value: 'el texto' },
    { type: 'text', value: ' y ' },
    { type: 'code', value: 'cohesión' },
    { type: 'text', value: '.' },
  ]);
});

test('parseMessageBlocks structures headings, bullets, numbered lists, and dividers cleanly', () => {
  const sample = [
    '### Ideas clave',
    '',
    '1. **Coherencia:** sentido global.',
    '  * *Ejemplo:* orden lógico.',
    '---',
    '- **Cohesión:** une frases.',
  ].join('\n');

  const blocks = parseMessageBlocks(sample);
  assert.equal(blocks[0]?.type, 'heading');
  assert.equal(blocks[1]?.type, 'numbered');
  assert.equal(blocks[2]?.type, 'bullet');
  if (blocks[2]?.type === 'bullet') {
    assert.equal(blocks[2].indent, 1);
  }
  assert.equal(blocks[3]?.type, 'divider');
  assert.equal(blocks[4]?.type, 'bullet');
});
