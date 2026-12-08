import { describe, expect, it } from 'vitest';
import { trimMessageHistory, truncateToolOutput } from '@cio/core/services/agent/context-window';

function toolMessage(type: string, output: unknown) {
  return { role: 'assistant', parts: [{ type, state: 'output-available', output }] };
}

describe('model context tool output trimming', () => {
  it('keeps full output for tools whose result later turns read back', () => {
    const playlist = { videos: Array.from({ length: 200 }, (_, index) => ({ id: `video-${index}` })) };
    const document = `<external_untrusted_document src="x">${'a'.repeat(5000)}</external_untrusted_document>`;

    const [playlistMessage, documentMessage] = trimMessageHistory([
      toolMessage('tool-list_youtube_playlist_videos', playlist),
      toolMessage('tool-fetch_documentation_url', document)
    ]);

    expect(playlistMessage.parts[0].output).toEqual(playlist);
    expect(documentMessage.parts[0].output).toBe(document);
  });

  it('truncates other tool output to the context budget', () => {
    const [message] = trimMessageHistory([toolMessage('tool-get_lesson_content', 'b'.repeat(5000))]);

    expect(message.parts[0].output.length).toBeLessThan(2100);
    expect(message.parts[0].output.endsWith('…[truncated]')).toBe(true);
  });

  it('closes an untrusted document wrapper when the cut lands inside it', () => {
    const output = `{"title":"<external_untrusted_document src=\\"youtube.com\\">${'c'.repeat(5000)}`;

    const truncated = truncateToolOutput(output);

    expect(truncated.endsWith('</external_untrusted_document>')).toBe(true);
  });
});
