import { Renderer } from '@openuidev/react-lang';
import { useState } from 'react';
import { langToMarkdown } from '../../utils/chat/openui-text';
import Answer from './Answer';
import { askLibrary } from './openui-library';

/**
 * Renders one streamed answer as OpenUI Lang cards. Errors are only reported once streaming ends;
 * any non-warning error (a small model emitting invalid Lang is expected) permanently switches to
 * the program's strings rendered as Markdown, so the visitor never sees raw Lang code.
 */
export default function OpenUIAnswer({
  text,
  isStreaming,
  onFallback,
}: {
  text: string;
  isStreaming: boolean;
  /** Called once when the answer falls back to Markdown, so the trace stops claiming cards. */
  onFallback?: () => void;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) return <Answer text={langToMarkdown(text)} />;
  return (
    <Renderer
      response={text}
      library={askLibrary}
      isStreaming={isStreaming}
      onError={(errors) => {
        if (!errors.some((e) => e.severity !== 'warning')) return;
        setFailed(true);
        onFallback?.();
      }}
    />
  );
}
