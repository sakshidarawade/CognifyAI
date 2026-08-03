// services/fileExportService.js

// Turns free text into a filesystem-safe filename fragment, capped so we
// don't end up with an absurdly long file name from a long first line.
const slugifyForFilename = (text) => {
  const firstLine = (text || 'CognifyAI Response').split('\n')[0];
  return firstLine
    .trim()
    .replace(/[^a-zA-Z0-9\s-]/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 40) || 'CognifyAI_Response';
};

/**
 * Builds an in-app "file" object out of `text` for the chat UI to render
 * as a message attachment.
 *
 * IMPORTANT: this never touches the filesystem or the native share sheet.
 * No RNFS.writeFile, no Share.open, no OS-level download/export of any
 * kind — whatever gets "generated" only ever exists as data attached to
 * the chat message, and the only thing a user can do with it is tap to
 * open FilePreviewModal and read it. That's intentional: this app should
 * never hand content off to another app or the OS, no matter how the
 * request is phrased ("export", "download", "save as file", etc).
 *
 * The returned shape matches what FilePreviewModal / the attachment chip
 * already expect (name, type, extractedText) so the existing preview
 * logic picks it up with zero changes on that end.
 */
export const exportTextAsFile = async (text) => {
  const trimmed = (text || '').trim();

  if (!trimmed) {
    throw new Error('Nothing to generate — the response is empty.');
  }

  const filename = `${slugifyForFilename(trimmed)}.txt`;

  return {
    name: filename,
    type: 'text/plain',
    extractedText: trimmed,
    size: trimmed.length,
    // No `uri` on purpose — there is no real file on disk, so nothing
    // downstream (Share, a "save" button, etc.) has anything to act on
    // even if someone adds one later by mistake.
  };
};