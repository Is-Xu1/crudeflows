import type { NewsCategory } from '../types/news.js';

const CATEGORY_RULES: Array<{ category: NewsCategory; keywords: RegExp }> = [
  {
    category: 'commodities',
    keywords:
      /\b(pipeline|crude|brent|wti|opec|lng|natural gas|refinery|refining|oilfield|shale|tanker|chokepoint|suez|panama canal|strait of hormuz|malacca|wheat|corn|soybean|grain|crop|harvest|copper|lithium|cobalt|iron ore|gold|silver|uranium|mining|mine strike|fertilizer|potash|coal|barge|freight)\b/i,
  },
  {
    category: 'conflict',
    keywords:
      /\b(war|missile|airstrike|strike|ceasefire|troops|military|drone|rebel|militia|shelling|invasion|frontline|combat|hostage|coup|insurgent|artillery|bombing|naval clash)\b/i,
  },
  {
    category: 'climate',
    keywords:
      /\b(climate|weather|storm|tornado|blizzard|freeze|frost|wildfire|flood|cyclone|hurricane|typhoon|drought|earthquake|tsunami|emissions|solar|wind farm|glacier|heatwave|volcano|deforestation|carbon|renewable)\b/i,
  },
  {
    category: 'technology',
    keywords:
      /\b(ai|artificial intelligence|semiconductor|chip|cyber|ransomware|satellite|spacecraft|orbit|quantum|software|data center|telecom|subsea cable|startup|robotics|openai|nvidia)\b/i,
  },
  {
    category: 'economy',
    keywords:
      /\b(inflation|central bank|interest rate|tariff|trade|gdp|recession|market|export|import|shipping|port|currency|bond|debt|bank|imf|supply chain|factory|stock)\b/i,
  },
  {
    category: 'health',
    keywords:
      /\b(outbreak|virus|vaccine|who|hospital|disease|mpox|cholera|pandemic|clinical|pharma|medical|public health|malaria|flu)\b/i,
  },
  {
    category: 'society',
    keywords:
      /\b(protest|strike|election|court|migration|refugee|housing|education|labor|union|police|rights|festival|census|transport|rail)\b/i,
  },
];

export function classifyNewsCategory(
  text: string,
  fallback: NewsCategory = 'geopolitics',
): NewsCategory {
  for (const rule of CATEGORY_RULES) {
    if (rule.keywords.test(text)) {
      return rule.category;
    }
  }
  return fallback;
}

export function estimateImportance(
  title: string,
  category: NewsCategory,
): 1 | 2 | 3 | 4 | 5 {
  if (
    /\b(breaking|war|ceasefire|summit|treaty|sanctions|central bank|crisis|emergency|earthquake|tsunami|coup)\b/i.test(
      title,
    )
  ) {
    return 5;
  }
  if (category === 'conflict' || category === 'geopolitics') {
    return 4;
  }
  if (
    category === 'economy' ||
    category === 'commodities' ||
    category === 'climate' ||
    category === 'technology'
  ) {
    return 3;
  }
  return 2;
}
