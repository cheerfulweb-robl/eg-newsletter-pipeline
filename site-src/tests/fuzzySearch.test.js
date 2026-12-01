import { describe, it, expect } from 'vitest';
import {
  matchesQuery,
  filterByQuery,
  filterByQueryWithMeta,
  stem,
  extractMenuSearchText,
  suggestDidYouMean,
} from '../src/utils/fuzzySearch.js';

describe('forgiving search', () => {
  const text = 'Butter Bee Bagel Co. fresh bagel sandwiches and berry pies at Route 48';

  it('finds plurals: bagels matches bagel and bagel matches bagels', () => {
    expect(matchesQuery('Fresh Bagel shop', 'bagels')).toBe(true);
    expect(matchesQuery('Fresh bagels shop', 'bagel')).toBe(true);
  });

  it('handles -ies and -es plurals', () => {
    expect(stem('berries')).toBe('berry');
    expect(stem('boxes')).toBe('box');
    expect(matchesQuery(text, 'berries')).toBe(true);
    expect(matchesQuery(text, 'pie')).toBe(true);
  });

  it('forgives small typos', () => {
    expect(matchesQuery(text, 'bagle')).toBe(true);
    expect(matchesQuery(text, 'begel')).toBe(true);
    expect(matchesQuery(text, 'sandwhiches')).toBe(true);
  });

  it('forgives 2-edit typos on longer words and double-letter / phonetic variants', () => {
    expect(matchesQuery('Keswick Family Restaurant', 'resturant')).toBe(true);
    expect(matchesQuery('All-day Breakfast & Brunch', 'brekfest')).toBe(true);
    expect(matchesQuery('East Gwillimbury Community Centre', 'gwillimbery')).toBe(true);
    expect(matchesQuery('Pefferlaw Creek Coffee Roasters', 'peferlaw cofee')).toBe(true);
    expect(matchesQuery('Sutton Pizza & Wings', 'piza')).toBe(true);
    expect(matchesQuery('Lakeside Fish and Chips', 'phish')).toBe(true);
  });

  it('strips conversational filler words like best, cheap, near me, places', () => {
    expect(matchesQuery('Sutton Pizza House Keswick', 'best pizza near keswick')).toBe(true);
    expect(matchesQuery('Keswick Breakfast Diner', 'good cheap places for breakfast')).toBe(true);
  });

  it('maps local synonyms and abbreviations to real directory categories and communities', () => {
    expect(matchesQuery('Tatlows Restaurant & Broiler Bar', 'food')).toBe(true);
    expect(matchesQuery('Annual Christmas Tree Lighting', 'xmas')).toBe(true);
    expect(matchesQuery('Main Street Hair Salon & Barber', 'haircut')).toBe(true);
    expect(matchesQuery('Keswick Auto Repair & Tire', 'mechanic')).toBe(true);
    expect(matchesQuery('Holland Landing Bakery', 'hl bakery')).toBe(true);
    expect(matchesQuery('East Gwillimbury Sports Complex', 'eg')).toBe(true);
    expect(matchesQuery("Jackson's Point Harbour", 'jp')).toBe(true);
  });

  it('ignores filler stop words and word order', () => {
    expect(matchesQuery(text, 'bagels at route 48')).toBe(true);
    expect(matchesQuery(text, 'route bagel')).toBe(true);
  });

  it('requires all meaningful words to match so unrelated listings are excluded', () => {
    const items = [
      { id: 1, title: 'Stephen Leacock Theatre' },
      { id: 2, title: 'Stephen Smith Plumbing' },
      { id: 3, title: 'Lake Simcoe Marina' },
    ];
    const res = filterByQuery(items, 'Stephen Leacock', (i) => i.title);
    expect(res.map((i) => i.id)).toEqual([1]);
  });

  it('ranks full matches ahead of partial matches', () => {
    const items = [
      { id: 1, title: 'Route 48 Pasta Night' },
      { id: 2, title: 'Route 48 Bagel Breakfast' },
    ];
    const res = filterByQuery(items, 'route 48 bagels', (i) => i.title);
    expect(res.map((i) => i.id)).toEqual([2]);
  });

  it('ranks weighted primary name matches above body description mentions', () => {
    const items = [
      { id: 1, name: 'Harbour Supply', category: 'Retail', body: 'Located across the street from Tatlows' },
      { id: 2, name: 'Tatlows', category: 'Dining', body: 'Breakfast, lunch, and dinner specials' },
    ];
    const res = filterByQuery(items, 'tatlows', (i) => ({
      primary: i.name,
      secondary: i.category,
      body: i.body,
    }));
    expect(res.map((i) => i.id)).toEqual([2, 1]);
  });

  it('falls back to partial matches only when 0 full matches exist', () => {
    const items = [
      { id: 1, title: 'Butter Bee Bagel Co.' },
      { id: 2, title: 'Lake Simcoe Marina' },
    ];
    const { items: res, isPartialFallback } = filterByQueryWithMeta(items, 'bagel espresso', (i) => i.title);
    expect(isPartialFallback).toBe(true);
    expect(res.map((i) => i.id)).toEqual([1]);
  });

  it('extracts searchable text from structured menu sections and raw_text', () => {
    const menu = {
      sections: [
        {
          title: 'Breakfast',
          raw_text: 'Eggs Benedict $16\nPeameal Bacon Sandwich',
          items: [{ name: 'Western Omelette', description: 'Served with home fries' }],
        },
      ],
    };
    const extracted = extractMenuSearchText(menu);
    expect(matchesQuery(extracted, 'breakfast')).toBe(true);
    expect(matchesQuery(extracted, 'eggs benedict')).toBe(true);
    expect(matchesQuery(extracted, 'omelette')).toBe(true);
    expect(matchesQuery(extracted, 'peameal')).toBe(true);
  });

  it('suggests close "Did you mean" alternatives for misspelled queries', () => {
    const candidates = ['Tatlows', 'Dining & Restaurant', 'Butter Bee Bagel', 'Keswick Pizza', 'Holland Landing Bakery'];
    expect(suggestDidYouMean('tatlowz', candidates, 3)).toContain('Tatlows');
    expect(suggestDidYouMean('resturant', candidates, 3)).toContain('Dining & Restaurant');
  });

  it('does not let short words match loosely', () => {
    expect(matchesQuery('cat food', 'car')).toBe(false);
    expect(matchesQuery(text, 'xyzzy')).toBe(false);
  });

  it('treats an empty query as a match and ignores case and apostrophes', () => {
    expect(matchesQuery(text, '')).toBe(true);
    expect(matchesQuery("Jackson's Point", 'JACKSONS')).toBe(true);
  });

  it('matches compound spacing variants (Corner House <-> Cornerhouse)', () => {
    expect(matchesQuery('The Cornerhouse Bistro Prime Rib', 'corner house')).toBe(true);
    expect(matchesQuery('The Cornerhouse Bistro Prime Rib', 'corner house rib')).toBe(true);
    expect(matchesQuery('Corner House Bistro', 'cornerhouse')).toBe(true);
  });
});
