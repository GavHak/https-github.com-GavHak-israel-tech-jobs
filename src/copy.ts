import type { Lang } from './types';

export interface CopyPack {
  hook: (pain: string) => string;
  hookBenefit: (benefit: string) => string;
  solutionKicker: (title: string) => string;
  solutionSub: (benefit: string) => string;
  proofKicker: (count: number) => string;
  ratingLabel: (rating: number) => string;
  offerKicker: (percent: number) => string;
  offerFallback: string;
  promoLabel: string;
  freeShipping: string;
  bestSeller: string;
  cta: string;
  limited: string;
  wasLabel: string;
  nowLabel: string;
  /** Default pain phrase when the product file does not declare one. */
  defaultPain: string;
  defaultBenefit: string;
}

const EN: CopyPack = {
  hook: (pain) => `Still dealing with ${pain}?`,
  hookBenefit: (benefit) => `${benefit}. In seconds.`,
  solutionKicker: (title) => `Meet ${title}`,
  solutionSub: (benefit) => benefit,
  proofKicker: (count) => `${count.toLocaleString('en-US')}+ happy customers`,
  ratingLabel: (rating) => `${rating.toFixed(1)} / 5`,
  offerKicker: (percent) => `Save ${percent}% today`,
  offerFallback: `Today only`,
  promoLabel: 'Code',
  freeShipping: 'Free shipping',
  bestSeller: 'Best seller',
  cta: 'Shop Now',
  limited: 'Limited time',
  wasLabel: 'Was',
  nowLabel: 'Now',
  defaultPain: 'the same old routine',
  defaultBenefit: 'An upgrade you feel on day one',
};

const HE: CopyPack = {
  hook: (pain) => `עדיין מתמודדים עם ${pain}?`,
  hookBenefit: (benefit) => `${benefit}. תוך שניות.`,
  solutionKicker: (title) => `הכירו את ${title}`,
  solutionSub: (benefit) => benefit,
  proofKicker: (count) => `${count.toLocaleString('en-US')}+ לקוחות מרוצים`,
  ratingLabel: (rating) => `${rating.toFixed(1)} מתוך 5`,
  offerKicker: (percent) => `חסכו ${percent}% היום`,
  offerFallback: 'היום בלבד',
  promoLabel: 'קוד הנחה',
  freeShipping: 'משלוח חינם',
  bestSeller: 'רב מכר',
  cta: 'קנו עכשיו',
  limited: 'לזמן מוגבל',
  wasLabel: 'במקום',
  nowLabel: 'עכשיו',
  defaultPain: 'אותה שגרה מעייפת',
  defaultBenefit: 'שדרוג שמרגישים כבר ביום הראשון',
};

export const copyFor = (lang: Lang): CopyPack => (lang === 'he' ? HE : EN);
