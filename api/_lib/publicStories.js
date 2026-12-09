// Only public metadata is ever projected; story text, submitter and notes stay private.
export function publicStory(row) {
  if (!row || typeof row.public_title !== 'string' || !row.public_title.trim() || !['new', 'planned', 'processing', 'recorded'].includes(row.status)) return null;
  return {
    title: typeof row.public_title === 'string' ? row.public_title.slice(0, 120) : null,
    status: row.status,
    videoUrl: row.status === 'recorded' ? safeVideoUrl(row.video_url) : null,
  };
}

export function safeVideoUrl(value) {
  if (!value || typeof value !== 'string' || value.length > 2048) return null;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    const allowed = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'tiktok.com', 'www.tiktok.com', 'vm.tiktok.com', 'instagram.com', 'www.instagram.com'];
    if (url.protocol !== 'https:' || !allowed.includes(host) || url.username || url.password || url.port) return null;
    return url.toString();
  } catch { return null; }
}
