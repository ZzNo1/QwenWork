// Phase 3.2b — file placeholder parsing
// DataBlock.source.url uses "share://files/{file_hash}/{filename}".

const SHARE_FILE_RE = /^share:\/\/files\/([0-9a-f]{64})\/(.+)$/;

export interface ParsedShareFile {
  hash: string;
  name: string;
}

export function parseShareUrl(url: string): ParsedShareFile | null {
  const m = SHARE_FILE_RE.exec(url);
  return m ? { hash: m[1], name: m[2] } : null;
}
