import { caseStudySlug, type CaseStudy } from '../data/portfolio';

export const cartridges = ['cadence', 'agentgate', 'understory'];

export function projectArt(study: Pick<CaseStudy, 'title'>) {
  const slug = caseStudySlug(study);
  const cover = cartridges.indexOf(slug);
  return cover === -1 ? `/after-hours/cases/${slug}.png` : `/after-hours/cover${cover}.png`;
}
