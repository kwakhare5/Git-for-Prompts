export function formatVersionLabel(
  v: { versionNumber: number; commitMessage: string | null | undefined },
  separator = '—'
): string {
  if (!v.commitMessage) {
    return `v${v.versionNumber}`;
  }

  const prefixRegex = new RegExp(`^v${v.versionNumber}\\s*[-·—:]?\\s*`, 'i');
  const cleanMessage = v.commitMessage.replace(prefixRegex, '').trim();

  return cleanMessage ? `v${v.versionNumber} ${separator} ${cleanMessage}` : `v${v.versionNumber}`;
}
