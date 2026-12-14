import React, { useMemo, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Clock,
  CloudFog,
  Compass,
  ShieldAlert,
  Sparkles,
  Trophy,
} from 'lucide-react';

interface MarkdownRendererProps {
  content: string;
  asSectionCards?: boolean;
}

/**
 * Parses inline markdown: `code/camera setting` badges and **bold** spans safely as React elements.
 */
function renderInline(text: string): React.ReactNode[] {
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return (
        <code
          key={idx}
          className="font-mono-num inline-block px-1.5 py-0.5 mx-0.5 text-[11.5px] font-semibold rounded bg-[var(--bg-surface-elevated)] border border-[var(--border-strong)] text-[var(--accent-primary)] align-baseline"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return <strong key={idx}>{token.slice(2, -2)}</strong>;
    }
    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}

function renderMarkdownBlocks(bodyLines: string[]): React.ReactNode[] {
  const elements: React.ReactNode[] = [];
  let listItems: string[] = [];
  let listType: 'ul' | 'ol' | null = null;

  const flushList = (keySuffix: number) => {
    if (listItems.length === 0 || !listType) return;
    if (listType === 'ul') {
      elements.push(
        <ul key={`ul-${keySuffix}`}>
          {listItems.map((item, i) => (
            <li key={i}>{renderInline(item)}</li>
          ))}
        </ul>
      );
    } else {
      elements.push(
        <ol key={`ol-${keySuffix}`}>
          {listItems.map((item, i) => (
            <li key={i}>{renderInline(item)}</li>
          ))}
        </ol>
      );
    }
    listItems = [];
    listType = null;
  };

  bodyLines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(idx);
      return;
    }

    // Horizontal rule (`---`, `***`, `___`)
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
      flushList(idx);
      elements.push(<hr key={`hr-${idx}`} className="my-3 border-[var(--border-hairline)]" />);
      return;
    }

    if (line.startsWith('### ')) {
      flushList(idx);
      elements.push(<h3 key={`h3-${idx}`}>{renderInline(line.slice(4))}</h3>);
      return;
    }

    const ulMatch = line.match(/^[-*・]\s+(.*)$/);
    if (ulMatch) {
      if (listType && listType !== 'ul') flushList(idx);
      listType = 'ul';
      listItems.push(ulMatch[1]);
      return;
    }

    const olMatch = line.match(/^\d+\.\s+(.*)$/);
    if (olMatch) {
      if (listType && listType !== 'ol') flushList(idx);
      listType = 'ol';
      listItems.push(olMatch[1]);
      return;
    }

    flushList(idx);
    elements.push(<p key={`p-${idx}`}>{renderInline(line)}</p>);
  });

  flushList(bodyLines.length);
  return elements;
}

function getSectionIcon(title: string) {
  if (/総合|スケジュール|結論|タイム/.test(title)) {
    return <Clock className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />;
  }
  if (/ランキング|目的別|おすすめ/.test(title)) {
    return <Trophy className="w-4 h-4 text-[var(--accent-amber)] shrink-0" />;
  }
  if (/天の川|光害|構図|方角/.test(title)) {
    return <Compass className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />;
  }
  if (/露出|フィルター|透明度|カメラ|レンズ/.test(title)) {
    return <Camera className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />;
  }
  if (/機材|ヒーター|三脚|防寒|装備|チェック/.test(title)) {
    return <ShieldAlert className="w-4 h-4 text-[var(--accent-amber)] shrink-0" />;
  }
  if (/雲海|翌朝|撤収/.test(title)) {
    return <CloudFog className="w-4 h-4 text-[var(--accent-amber)] shrink-0" />;
  }
  return <Sparkles className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />;
}

interface ParsedSection {
  title: string | null;
  lines: string[];
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  content,
  asSectionCards = true,
}) => {
  const sections = useMemo<ParsedSection[]>(() => {
    const rawLines = content.split(/\r?\n/);
    const parsed: ParsedSection[] = [];
    let current: ParsedSection = { title: null, lines: [] };

    for (const rawLine of rawLines) {
      const trimmed = rawLine.trim();
      if (trimmed.startsWith('## ') || trimmed.startsWith('# ')) {
        if (current.title !== null || current.lines.some((l) => l.trim().length > 0)) {
          parsed.push(current);
        }
        const headingText = trimmed.startsWith('## ') ? trimmed.slice(3).trim() : trimmed.slice(2).trim();
        current = { title: headingText, lines: [] };
      } else {
        current.lines.push(rawLine);
      }
    }
    if (current.title !== null || current.lines.some((l) => l.trim().length > 0)) {
      parsed.push(current);
    }
    return parsed;
  }, [content]);

  const [collapsedMap, setCollapsedMap] = useState<Record<number, boolean>>({});

  const hasStructuredHeadings = asSectionCards && sections.some((s) => s.title !== null);

  if (!hasStructuredHeadings) {
    return <div className="briefing-content">{renderMarkdownBlocks(content.split(/\r?\n/))}</div>;
  }

  return (
    <div className="space-y-2.5">
      {sections.map((section, idx) => {
        if (!section.title) {
          const introBlocks = renderMarkdownBlocks(section.lines);
          if (introBlocks.length === 0) return null;
          return (
            <div
              key={`intro-${idx}`}
              className="briefing-content p-3 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
            >
              {introBlocks}
            </div>
          );
        }

        const isCollapsed = Boolean(collapsedMap[idx]);
        return (
          <div
            key={`sec-${idx}`}
            className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden"
          >
            <button
              type="button"
              onClick={() =>
                setCollapsedMap((prev) => ({ ...prev, [idx]: !prev[idx] }))
              }
              aria-expanded={!isCollapsed}
              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left bg-[var(--bg-surface-elevated)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                {getSectionIcon(section.title)}
                <span className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] leading-snug">
                  {renderInline(section.title)}
                </span>
              </div>
              {isCollapsed ? (
                <ChevronDown className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
              ) : (
                <ChevronUp className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
              )}
            </button>

            {!isCollapsed && (
              <div className="briefing-content px-3.5 py-3 border-t border-[var(--border-hairline)]">
                {renderMarkdownBlocks(section.lines)}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
