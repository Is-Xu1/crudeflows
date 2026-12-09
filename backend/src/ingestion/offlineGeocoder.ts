import fs from 'node:fs';
import type { GeoLocation } from '../types/news.js';
import type { GeocoderHook } from './ingestionPipeline.js';
import type { RawScrapedArticle } from './scraperContract.js';

interface CompactCity {
  n: string;
  a: string;
  lat: number;
  lon: number;
  cc: string;
  cn: string;
  r: string;
  pop: number;
  cap: number;
}

interface CompactCountry {
  name: string;
  capital: string;
  pop: number;
}

interface GazetteerFile {
  countries: Record<string, CompactCountry>;
  cities: CompactCity[];
}

interface PlaceCandidate {
  lat: number;
  lon: number;
  placeName: string;
  region?: string;
  country: string;
  countryCode: string;
  score: number;
}

const AMBIGUOUS_SINGLE_WORDS = new Set([
  'nice',
  'reading',
  'mobile',
  'bath',
  'orange',
  'normal',
  'deal',
  'hope',
  'union',
  'best',
  'most',
  'same',
  'new',
  'old',
  'york',
  'man',
  'march',
  'may',
  'august',
  'police',
  'city',
  'bay',
  'mission',
  'independence',
  'liberty',
  'enterprise',
  'university',
  'spring',
  'sterling',
  'media',
  'sale',
  'gap',
  'split',
  'bar',
  'born',
  'date',
  'boom',
  'hale',
  'lead',
  'fast',
  'hot',
  'cold',
  'sun',
  'moon',
  'star',
  'green',
  'white',
  'black',
  'red',
  'blue',
  'brown',
  'young',
  'king',
  'queen',
  'prince',
  'victoria',
  'george',
  'david',
  'peter',
  'paul',
  'mark',
  'john',
  'james',
  'mary',
  'elizabeth',
  'charles',
  'henry',
  'albert',
  'alexander',
  'columbia',
  'turkey', // handled carefully via alias/country
  'jordan',
  'georgia',
  'chad',
  'mali',
  'niger',
  'of',
  'in',
  'on',
  'at',
  'to',
  'for',
  'as',
  'it',
  'or',
  'an',
  'by',
  'la',
  'el',
  'de',
  'san',
  'santa',
  'north',
  'south',
  'east',
  'west',
  'central',
  'street',
  'park',
  'lake',
  'river',
  'island',
  'port',
  'fort',
  'mount',
]);

const ALIAS_PLACES: Record<
  string,
  { lat: number; lon: number; placeName: string; country: string; cc: string; region?: string }
> = {
  'united states': { lat: 38.9072, lon: -77.0369, placeName: 'Washington, D.C.', country: 'United States', cc: 'US', region: 'District of Columbia' },
  'u.s.': { lat: 38.9072, lon: -77.0369, placeName: 'Washington, D.C.', country: 'United States', cc: 'US', region: 'District of Columbia' },
  'usa': { lat: 38.9072, lon: -77.0369, placeName: 'Washington, D.C.', country: 'United States', cc: 'US', region: 'District of Columbia' },
  'white house': { lat: 38.9072, lon: -77.0369, placeName: 'Washington, D.C.', country: 'United States', cc: 'US', region: 'District of Columbia' },
  'pentagon': { lat: 38.8719, lon: -77.0563, placeName: 'Washington, D.C.', country: 'United States', cc: 'US', region: 'Virginia' },
  'wall street': { lat: 40.7128, lon: -74.006, placeName: 'New York', country: 'United States', cc: 'US', region: 'New York' },
  'silicon valley': { lat: 37.3875, lon: -122.0575, placeName: 'San Jose', country: 'United States', cc: 'US', region: 'California' },
  'california': { lat: 37.7749, lon: -122.4194, placeName: 'San Francisco', country: 'United States', cc: 'US', region: 'California' },
  'texas': { lat: 30.2672, lon: -97.7431, placeName: 'Austin', country: 'United States', cc: 'US', region: 'Texas' },
  'florida': { lat: 25.7617, lon: -80.1918, placeName: 'Miami', country: 'United States', cc: 'US', region: 'Florida' },
  'united kingdom': { lat: 51.5072, lon: -0.1276, placeName: 'London', country: 'United Kingdom', cc: 'GB', region: 'England' },
  'u.k.': { lat: 51.5072, lon: -0.1276, placeName: 'London', country: 'United Kingdom', cc: 'GB', region: 'England' },
  'britain': { lat: 51.5072, lon: -0.1276, placeName: 'London', country: 'United Kingdom', cc: 'GB', region: 'England' },
  'british': { lat: 51.5072, lon: -0.1276, placeName: 'London', country: 'United Kingdom', cc: 'GB', region: 'England' },
  'scotland': { lat: 55.9533, lon: -3.1883, placeName: 'Edinburgh', country: 'United Kingdom', cc: 'GB', region: 'Scotland' },
  'european union': { lat: 50.8503, lon: 4.3517, placeName: 'Brussels', country: 'Belgium', cc: 'BE', region: 'Brussels' },
  'eu': { lat: 50.8503, lon: 4.3517, placeName: 'Brussels', country: 'Belgium', cc: 'BE', region: 'Brussels' },
  'nato': { lat: 50.8768, lon: 4.4258, placeName: 'Brussels', country: 'Belgium', cc: 'BE', region: 'Brussels' },
  'kremlin': { lat: 55.7558, lon: 37.6173, placeName: 'Moscow', country: 'Russia', cc: 'RU', region: 'Moscow' },
  'gaza': { lat: 31.5017, lon: 34.4668, placeName: 'Gaza City', country: 'Palestine', cc: 'PS', region: 'Gaza Strip' },
  'west bank': { lat: 31.9038, lon: 35.2034, placeName: 'Ramallah', country: 'Palestine', cc: 'PS', region: 'West Bank' },
  'taiwan': { lat: 25.033, lon: 121.5654, placeName: 'Taipei', country: 'Taiwan', cc: 'TW', region: 'Taipei' },
  'south korea': { lat: 37.5665, lon: 126.978, placeName: 'Seoul', country: 'South Korea', cc: 'KR', region: 'Seoul' },
  'north korea': { lat: 39.0392, lon: 125.7625, placeName: 'Pyongyang', country: 'North Korea', cc: 'KP', region: 'Pyongyang' },
  'ukraine': { lat: 50.4501, lon: 30.5234, placeName: 'Kyiv', country: 'Ukraine', cc: 'UA', region: 'Kyiv' },
  'russia': { lat: 55.7558, lon: 37.6173, placeName: 'Moscow', country: 'Russia', cc: 'RU', region: 'Moscow' },
  'china': { lat: 39.9042, lon: 116.4074, placeName: 'Beijing', country: 'China', cc: 'CN', region: 'Beijing' },
  'india': { lat: 28.6139, lon: 77.209, placeName: 'New Delhi', country: 'India', cc: 'IN', region: 'Delhi' },
  'japan': { lat: 35.6762, lon: 139.6503, placeName: 'Tokyo', country: 'Japan', cc: 'JP', region: 'Tokyo' },
  'france': { lat: 48.8566, lon: 2.3522, placeName: 'Paris', country: 'France', cc: 'FR', region: 'Île-de-France' },
  'germany': { lat: 52.52, lon: 13.405, placeName: 'Berlin', country: 'Germany', cc: 'DE', region: 'Berlin' },
  'brazil': { lat: -15.7975, lon: -47.8919, placeName: 'Brasília', country: 'Brazil', cc: 'BR', region: 'DF' },
  'australia': { lat: -35.2809, lon: 149.13, placeName: 'Canberra', country: 'Australia', cc: 'AU', region: 'ACT' },
  'canada': { lat: 45.4215, lon: -75.6972, placeName: 'Ottawa', country: 'Canada', cc: 'CA', region: 'Ontario' },
  'iran': { lat: 35.6892, lon: 51.389, placeName: 'Tehran', country: 'Iran', cc: 'IR', region: 'Tehran' },
  'israel': { lat: 31.7683, lon: 35.2137, placeName: 'Jerusalem', country: 'Israel', cc: 'IL', region: 'Jerusalem' },
  'syria': { lat: 33.5138, lon: 36.2765, placeName: 'Damascus', country: 'Syria', cc: 'SY', region: 'Damascus' },
  'sudan': { lat: 15.5007, lon: 32.5599, placeName: 'Khartoum', country: 'Sudan', cc: 'SD', region: 'Khartoum' },
  'turkey': { lat: 39.9334, lon: 32.8597, placeName: 'Ankara', country: 'Turkey', cc: 'TR', region: 'Ankara' },
  'türkiye': { lat: 39.9334, lon: 32.8597, placeName: 'Ankara', country: 'Turkey', cc: 'TR', region: 'Ankara' },
  'south africa': { lat: -26.2041, lon: 28.0473, placeName: 'Johannesburg', country: 'South Africa', cc: 'ZA', region: 'Gauteng' },
  'nigeria': { lat: 9.0765, lon: 7.3986, placeName: 'Abuja', country: 'Nigeria', cc: 'NG', region: 'FCT' },
  'egypt': { lat: 30.0444, lon: 31.2357, placeName: 'Cairo', country: 'Egypt', cc: 'EG', region: 'Cairo' },
  'mexico': { lat: 19.4326, lon: -99.1332, placeName: 'Mexico City', country: 'Mexico', cc: 'MX', region: 'CDMX' },
  'argentina': { lat: -34.6037, lon: -58.3816, placeName: 'Buenos Aires', country: 'Argentina', cc: 'AR', region: 'Buenos Aires' },
  'indonesia': { lat: -6.2088, lon: 106.8456, placeName: 'Jakarta', country: 'Indonesia', cc: 'ID', region: 'Jakarta' },
  'pakistan': { lat: 33.6844, lon: 73.0479, placeName: 'Islamabad', country: 'Pakistan', cc: 'PK', region: 'Islamabad' },
};

export class OfflineGeocoder implements GeocoderHook {
  private readonly cityMap = new Map<string, CompactCity[]>();
  private readonly countryCapitalMap = new Map<
    string,
    { lat: number; lon: number; placeName: string; country: string; cc: string }
  >();

  constructor(gazetteerPath: string) {
    this.loadGazetteer(gazetteerPath);
  }

  private loadGazetteer(gazetteerPath: string): void {
    if (!fs.existsSync(gazetteerPath)) {
      console.warn(`Gazetteer not found at ${gazetteerPath}; geocoder running with aliases only.`);
      return;
    }

    const raw = fs.readFileSync(gazetteerPath, 'utf-8');
    const data = JSON.parse(raw) as GazetteerFile;

    const capitalLookup = new Map<string, CompactCity>();

    for (const city of data.cities) {
      const keys = new Set<string>([city.n.toLowerCase()]);
      if (city.a) keys.add(city.a.toLowerCase());

      for (const key of keys) {
        const isSingleWord = !key.includes(' ');
        if (isSingleWord && AMBIGUOUS_SINGLE_WORDS.has(key)) {
          continue;
        }
        // Keep single-word cities >= 60k pop or capitals to prevent obscure small-town false matches
        if (isSingleWord && city.pop < 60_000 && city.cap === 0) {
          continue;
        }

        const existing = this.cityMap.get(key);
        if (existing) {
          existing.push(city);
        } else {
          this.cityMap.set(key, [city]);
        }
      }

      if (city.cap === 1) {
        const prev = capitalLookup.get(city.cc);
        if (!prev || city.pop > prev.pop) {
          capitalLookup.set(city.cc, city);
        }
      }
    }

    // Sort candidate lists by population descending so highest-signal city is first
    for (const list of this.cityMap.values()) {
      list.sort((a, b) => b.cap * 10_000_000 + b.pop - (a.cap * 10_000_000 + a.pop));
    }

    for (const [cc, info] of Object.entries(data.countries)) {
      const cap = capitalLookup.get(cc);
      if (!cap) continue;
      const countryKey = info.name.toLowerCase();
      if (!AMBIGUOUS_SINGLE_WORDS.has(countryKey)) {
        this.countryCapitalMap.set(countryKey, {
          lat: cap.lat,
          lon: cap.lon,
          placeName: cap.n,
          country: info.name,
          cc,
        });
      }
    }
  }

  async resolve(article: RawScrapedArticle): Promise<GeoLocation | null> {
    const titleMatches = this.findCandidates(
      article.title,
      3.0,
      article.locationHint?.countryCode,
    );
    const bodyMatches = this.findCandidates(
      article.bodyOrExcerpt,
      1.0,
      article.locationHint?.countryCode,
    );

    const combined = [...titleMatches, ...bodyMatches];
    if (combined.length > 0) {
      combined.sort((a, b) => b.score - a.score);
      const best = combined[0];
      return {
        lat: best.lat,
        lon: best.lon,
        placeName: best.placeName,
        region: best.region,
        country: best.country,
        countryCode: best.countryCode,
      };
    }

    const hint = article.locationHint;
    if (
      hint &&
      typeof hint.lat === 'number' &&
      typeof hint.lon === 'number' &&
      hint.placeName &&
      hint.country &&
      hint.countryCode
    ) {
      return {
        lat: hint.lat,
        lon: hint.lon,
        placeName: hint.placeName,
        region: hint.region,
        country: hint.country,
        countryCode: hint.countryCode,
      };
    }

    return null;
  }

  private findCandidates(
    text: string,
    weightMultiplier: number,
    countryBias?: string,
  ): PlaceCandidate[] {
    if (!text) return [];
    const results: PlaceCandidate[] = [];

    // 1. Check explicit dateline like "TOKYO —" or "KYIV, Ukraine -"
    const datelineMatch = text.match(
      /^([A-Z][A-Za-z.\s'-]{2,26})(?:,\s*[A-Za-z.\s]{2,20})?\s*[—–-]{1,2}\s/,
    );
    if (datelineMatch) {
      const candidate = this.lookupPhrase(
        datelineMatch[1].trim(),
        weightMultiplier * 2.5,
        countryBias,
      );
      if (candidate) results.push(candidate);
    }

    // 2. Scan capitalized tokens & multi-word proper-noun n-grams (up to 3 words)
    const tokenRegex = /\b(?:[A-Z][A-Za-z.'’-]+|U\.S\.|U\.K\.|EU|UN|NATO)\b/g;
    const matches: Array<{ word: string; index: number; end: number }> = [];
    let m: RegExpExecArray | null;
    while ((m = tokenRegex.exec(text)) !== null) {
      const cleanedWord = m[0]
        .replace(/[’']/g, "'")
        .replace(/'s$/i, '');
      matches.push({
        word: cleanedWord,
        index: m.index,
        end: m.index + m[0].length,
      });
    }

    for (let i = 0; i < matches.length; i += 1) {
      // Earlier mentions in a headline are usually the primary subject location
      const positionFactor = 1.15 - (matches[i].index / Math.max(1, text.length)) * 0.25;

      // Try 3-gram, 2-gram, then 1-gram only when adjacent in text
      for (let span = 3; span >= 1; span -= 1) {
        if (i + span > matches.length) continue;

        let contiguous = true;
        for (let k = 0; k < span - 1; k += 1) {
          const gap = text.slice(matches[i + k].end, matches[i + k + 1].index);
          if (!/^\s+$/.test(gap)) {
            contiguous = false;
            break;
          }
        }
        if (!contiguous) continue;

        const phrase = matches
          .slice(i, i + span)
          .map((t) => t.word)
          .join(' ');
        const hit = this.lookupPhrase(
          phrase,
          weightMultiplier * positionFactor * (span > 1 ? 1.4 : 1.0),
          countryBias,
        );
        if (hit) {
          results.push(hit);
          if (span > 1) {
            i += span - 1;
            break;
          }
        }
      }
    }

    return results;
  }

  private lookupPhrase(
    phrase: string,
    baseWeight: number,
    countryBias?: string,
  ): PlaceCandidate | null {
    const lower = phrase.toLowerCase();

    const alias = ALIAS_PLACES[lower];
    if (alias) {
      return {
        lat: alias.lat,
        lon: alias.lon,
        placeName: alias.placeName,
        region: alias.region,
        country: alias.country,
        countryCode: alias.cc,
        score: baseWeight * 1.15,
      };
    }

    const cities = this.cityMap.get(lower);
    if (cities && cities.length > 0) {
      let chosen = cities[0];
      if (countryBias) {
        const biased = cities.find((c) => c.cc === countryBias);
        if (biased) chosen = biased;
      }
      const popScore = Math.log10(Math.max(10_000, chosen.pop)) / 7;
      return {
        lat: chosen.lat,
        lon: chosen.lon,
        placeName: chosen.n,
        region: chosen.r || undefined,
        country: chosen.cn,
        countryCode: chosen.cc,
        score: baseWeight * (1.1 + popScore * 0.25 + (chosen.cap ? 0.15 : 0)),
      };
    }

    const country = this.countryCapitalMap.get(lower);
    if (country) {
      return {
        lat: country.lat,
        lon: country.lon,
        placeName: country.placeName,
        country: country.country,
        countryCode: country.cc,
        score: baseWeight * 0.95,
      };
    }

    return null;
  }
}
