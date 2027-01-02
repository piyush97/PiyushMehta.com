/** Match illustration subjects to slugs so the art stays with a story as the archive grows. */
export function storyArt(slug: string): string {
  const topics = [
    /bill|cost|budget|pricing/,
    /rag-|retrieval|context|search/,
    /event|email|webhook|messag|queue|cron|zdr/,
    /python|javascript|typescript|react|cli|shell/,
    /distraction|todo|test|review|hiring|career|interview/,
    /cloud|aws|homelab|proxmox|docker|server|database|sql|cache/,
    /security|sandbox|trust|vuln|auth|cve-|privacy/,
  ];
  const match = topics.findIndex((subject) => subject.test(slug));
  return `/after-hours/story${match < 0 ? topics.length : match}.png`;
}
