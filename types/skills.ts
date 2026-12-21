export interface SkillStat {
  id: string;
  slug: string;
  name: string;
  source: string;
  installs: number;
  sourceType?: 'github' | 'well-known';
  installUrl?: string | null;
  url: string;
}

export interface SkillsOverview {
  sources: string[];
  items: SkillStat[];
  totalInstalls: number;
}
