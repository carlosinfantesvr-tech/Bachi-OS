import { Fragment } from 'react';
import { parseMessageBlocks, type InlineSegment } from '../shared/formatMarkdown';

interface FormattedMessageProps {
  text: string;
  isUser?: boolean;
}

function renderInline(segments: InlineSegment[], isUser: boolean) {
  return segments.map((seg, i) => {
    if (seg.type === 'bold') {
      return (
        <strong
          key={i}
          className={isUser ? 'font-bold text-white' : 'font-semibold text-white'}
        >
          {seg.value}
        </strong>
      );
    }
    if (seg.type === 'italic') {
      return (
        <em
          key={i}
          className={isUser ? 'italic text-violet-100' : 'italic text-slate-300'}
        >
          {seg.value}
        </em>
      );
    }
    if (seg.type === 'code') {
      return (
        <code
          key={i}
          className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[0.85em] text-teal-200"
        >
          {seg.value}
        </code>
      );
    }
    return <Fragment key={i}>{seg.value}</Fragment>;
  });
}

export function FormattedMessage({ text, isUser = false }: FormattedMessageProps) {
  const blocks = parseMessageBlocks(text);

  return (
    <div className="space-y-2.5 text-sm leading-relaxed">
      {blocks.map((block, idx) => {
        if (block.type === 'divider') {
          return <hr key={idx} className="border-white/[0.08] my-2" />;
        }

        if (block.type === 'heading') {
          return (
            <div
              key={idx}
              className="pt-1 font-bold text-white tracking-tight text-[15px]"
            >
              {renderInline(block.segments, isUser)}
            </div>
          );
        }

        if (block.type === 'bullet') {
          return (
            <div
              key={idx}
              className={`flex items-start gap-2 ${block.indent > 0 ? 'pl-4' : ''}`}
            >
              <span
                className={`mt-2 h-1.5 w-1.5 rounded-full shrink-0 ${
                  isUser ? 'bg-white/80' : 'bg-teal-300/80'
                }`}
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1">{renderInline(block.segments, isUser)}</span>
            </div>
          );
        }

        if (block.type === 'numbered') {
          return (
            <div key={idx} className="flex items-start gap-2">
              <span
                className={`font-semibold tabular-nums shrink-0 ${
                  isUser ? 'text-white' : 'text-violet-300'
                }`}
              >
                {block.index}.
              </span>
              <span className="min-w-0 flex-1">{renderInline(block.segments, isUser)}</span>
            </div>
          );
        }

        return (
          <p key={idx} className="whitespace-pre-line">
            {renderInline(block.segments, isUser)}
          </p>
        );
      })}
    </div>
  );
}
