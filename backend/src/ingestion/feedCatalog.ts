import type { NewsCategory } from '../types/news.js';

export interface FeedDefinition {
  id: string;
  sourceName: string;
  url: string;
  defaultCategory: NewsCategory;
  /** Optional fallback when a strictly regional/national feed article lacks an explicit city */
  regionHint?: {
    placeName: string;
    region?: string;
    country: string;
    countryCode: string;
    lat: number;
    lon: number;
  };
}

export const GLOBAL_RSS_FEEDS: FeedDefinition[] = [
  // NYTimes (headlines & RSS summaries — free public RSS)
  {
    id: 'nyt-world',
    sourceName: 'NYTimes',
    url: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml',
    defaultCategory: 'geopolitics',
  },
  {
    id: 'nyt-europe',
    sourceName: 'NYTimes',
    url: 'https://rss.nytimes.com/services/xml/rss/nyt/Europe.xml',
    defaultCategory: 'geopolitics',
  },
  {
    id: 'nyt-asia',
    sourceName: 'NYTimes',
    url: 'https://rss.nytimes.com/services/xml/rss/nyt/AsiaPacific.xml',
    defaultCategory: 'geopolitics',
  },
  {
    id: 'nyt-mideast',
    sourceName: 'NYTimes',
    url: 'https://rss.nytimes.com/services/xml/rss/nyt/MiddleEast.xml',
    defaultCategory: 'geopolitics',
  },
  {
    id: 'nyt-africa',
    sourceName: 'NYTimes',
    url: 'https://rss.nytimes.com/services/xml/rss/nyt/Africa.xml',
    defaultCategory: 'geopolitics',
  },
  {
    id: 'nyt-americas',
    sourceName: 'NYTimes',
    url: 'https://rss.nytimes.com/services/xml/rss/nyt/Americas.xml',
    defaultCategory: 'geopolitics',
  },
  {
    id: 'nyt-economy',
    sourceName: 'NYTimes',
    url: 'https://rss.nytimes.com/services/xml/rss/nyt/Economy.xml',
    defaultCategory: 'economy',
  },
  {
    id: 'nyt-tech',
    sourceName: 'NYTimes',
    url: 'https://rss.nytimes.com/services/xml/rss/nyt/Technology.xml',
    defaultCategory: 'technology',
  },

  // Financial Times (headlines & RSS summaries — free public RSS)
  {
    id: 'ft-world',
    sourceName: 'Financial Times',
    url: 'https://www.ft.com/world?format=rss',
    defaultCategory: 'economy',
  },
  {
    id: 'ft-markets',
    sourceName: 'Financial Times',
    url: 'https://www.ft.com/markets?format=rss',
    defaultCategory: 'economy',
  },

  // BBC News regional & world feeds
  {
    id: 'bbc-world',
    sourceName: 'BBC News',
    url: 'https://feeds.bbci.co.uk/news/world/rss.xml',
    defaultCategory: 'geopolitics',
  },
  {
    id: 'bbc-europe',
    sourceName: 'BBC News',
    url: 'https://feeds.bbci.co.uk/news/world/europe/rss.xml',
    defaultCategory: 'geopolitics',
  },
  {
    id: 'bbc-asia',
    sourceName: 'BBC News',
    url: 'https://feeds.bbci.co.uk/news/world/asia/rss.xml',
    defaultCategory: 'geopolitics',
  },
  {
    id: 'bbc-africa',
    sourceName: 'BBC News',
    url: 'https://feeds.bbci.co.uk/news/world/africa/rss.xml',
    defaultCategory: 'geopolitics',
  },
  {
    id: 'bbc-mideast',
    sourceName: 'BBC News',
    url: 'https://feeds.bbci.co.uk/news/world/middle_east/rss.xml',
    defaultCategory: 'geopolitics',
  },
  {
    id: 'bbc-latam',
    sourceName: 'BBC News',
    url: 'https://feeds.bbci.co.uk/news/world/latin_america/rss.xml',
    defaultCategory: 'geopolitics',
  },
  {
    id: 'bbc-tech',
    sourceName: 'BBC News',
    url: 'https://feeds.bbci.co.uk/news/technology/rss.xml',
    defaultCategory: 'technology',
  },

  // Major international broadcasters & wires
  {
    id: 'aljazeera-all',
    sourceName: 'Al Jazeera',
    url: 'https://www.aljazeera.com/xml/rss/all.xml',
    defaultCategory: 'geopolitics',
  },
  {
    id: 'guardian-world',
    sourceName: 'The Guardian',
    url: 'https://www.theguardian.com/world/rss',
    defaultCategory: 'geopolitics',
  },
  {
    id: 'france24-en',
    sourceName: 'France 24',
    url: 'https://www.france24.com/en/rss',
    defaultCategory: 'geopolitics',
  },
  {
    id: 'dw-world',
    sourceName: 'DW News',
    url: 'https://rss.dw.com/rdf/rss-en-world',
    defaultCategory: 'geopolitics',
  },
  {
    id: 'npr-world',
    sourceName: 'NPR',
    url: 'https://feeds.npr.org/1004/rss.xml',
    defaultCategory: 'geopolitics',
  },
  {
    id: 'cbc-canada',
    sourceName: 'CBC News',
    url: 'https://www.cbc.ca/webfeed/rss/rss-canada',
    defaultCategory: 'society',
    regionHint: {
      placeName: 'Ottawa',
      region: 'Ontario',
      country: 'Canada',
      countryCode: 'CA',
      lat: 45.4215,
      lon: -75.6972,
    },
  },
  {
    id: 'abc-au',
    sourceName: 'ABC News AU',
    url: 'https://www.abc.net.au/news/feed/45910/rss.xml',
    defaultCategory: 'society',
    regionHint: {
      placeName: 'Sydney',
      region: 'New South Wales',
      country: 'Australia',
      countryCode: 'AU',
      lat: -33.8688,
      lon: 151.2093,
    },
  },
  {
    id: 'un-news',
    sourceName: 'UN News',
    url: 'https://news.un.org/feed/subscribe/en/news/all/rss.xml',
    defaultCategory: 'geopolitics',
  },
  {
    id: 'techcrunch',
    sourceName: 'TechCrunch',
    url: 'https://techcrunch.com/feed/',
    defaultCategory: 'technology',
  },

  // Commodities, energy, agriculture & supply-chain RSS feeds
  {
    id: 'eia-today-energy',
    sourceName: 'EIA Today in Energy',
    url: 'https://www.eia.gov/rss/todayinenergy.xml',
    defaultCategory: 'commodities',
    regionHint: {
      placeName: 'Washington, D.C.',
      region: 'District of Columbia',
      country: 'United States',
      countryCode: 'US',
      lat: 38.9072,
      lon: -77.0369,
    },
  },
  {
    id: 'usda-releases',
    sourceName: 'USDA',
    url: 'https://www.usda.gov/rss/latest-releases.xml',
    defaultCategory: 'commodities',
    regionHint: {
      placeName: 'Washington, D.C.',
      region: 'District of Columbia',
      country: 'United States',
      countryCode: 'US',
      lat: 38.9072,
      lon: -77.0369,
    },
  },
  {
    id: 'oilprice-news',
    sourceName: 'OilPrice',
    url: 'https://oilprice.com/rss/main',
    defaultCategory: 'commodities',
  },
  {
    id: 'mining-com',
    sourceName: 'Mining.com',
    url: 'https://www.mining.com/feed/',
    defaultCategory: 'commodities',
  },
  {
    id: 'freightwaves',
    sourceName: 'FreightWaves',
    url: 'https://www.freightwaves.com/feed',
    defaultCategory: 'commodities',
  },
  {
    id: 'ft-commodities',
    sourceName: 'Financial Times',
    url: 'https://www.ft.com/commodities?format=rss',
    defaultCategory: 'commodities',
  },
  {
    id: 'nhc-atlantic',
    sourceName: 'NOAA NHC Atlantic',
    url: 'https://www.nhc.noaa.gov/index-at.xml',
    defaultCategory: 'climate',
    regionHint: {
      placeName: 'Miami / Atlantic Basin',
      region: 'Florida',
      country: 'United States',
      countryCode: 'US',
      lat: 25.7617,
      lon: -80.1918,
    },
  },
  {
    id: 'nhc-pacific',
    sourceName: 'NOAA NHC Pacific',
    url: 'https://www.nhc.noaa.gov/index-ep.xml',
    defaultCategory: 'climate',
    regionHint: {
      placeName: 'Eastern Pacific Basin',
      country: 'International Waters',
      countryCode: 'XP',
      lat: 16.0,
      lon: -110.0,
    },
  },
];
