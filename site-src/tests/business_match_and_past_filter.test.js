import { describe, it, expect } from 'vitest';
import { isListingExpired, parseToMidnight } from '../src/services/discoveryService.js';
import { businessesMatch, coreBusinessSearchTerm, apostropheTolerantLike } from '../src/utils/businessMatch.js';

const dec1 = new Date(2026, 11, 1, 0, 0, 0, 0); // Dec 1, 2026

describe('businessMatch canonical linking', () => {
  it('links Tipsy Goose Bar & Grill with Tipsy Goose Holland Landing', () => {
    expect(coreBusinessSearchTerm('Tipsy Goose Bar & Grill')).toBe('Tipsy Goose');
    expect(coreBusinessSearchTerm('Tipsy Goose Holland Landing')).toBe('Tipsy Goose');
    expect(businessesMatch('Tipsy Goose Bar & Grill', 'Tipsy Goose Holland Landing')).toBe(true);
  });

  it('links Lake Simcoe Arms with Lake Simcoe Arms Pub & Restaurant', () => {
    expect(coreBusinessSearchTerm('Lake Simcoe Arms Pub & Restaurant')).toBe('Lake Simcoe Arms');
    expect(businessesMatch('Lake Simcoe Arms', 'Lake Simcoe Arms Pub & Restaurant')).toBe(true);
  });

  it('links Tatlows, Tatlow\'s, and Tatlows Broiler Bar with apostrophe tolerance', () => {
    expect(businessesMatch('Tatlows', 'Tatlows Broiler Bar')).toBe(true);
    expect(businessesMatch("Tatlow's", 'Tatlows Broiler Bar')).toBe(true);
    expect(businessesMatch("Tatlow's", 'Tatlows')).toBe(true);
    expect(apostropheTolerantLike("Tatlow's")).toBe('Tatlow%s');
    expect(apostropheTolerantLike('Tatlows')).toBe('Tatlow%s');
  });

  it('never false-matches distinct businesses sharing only a town name', () => {
    expect(businessesMatch('Sutton Bakery', 'Sutton Pub')).toBe(false);
    expect(businessesMatch('Keswick Cafe', 'Keswick Grill')).toBe(false);
    expect(businessesMatch('Town of Georgina', 'Georgina Public Library')).toBe(false);
  });
});

describe('isListingExpired prevents past events from surfacing in search', () => {
  it('parses natural-language date labels that include time ranges and bullet separators', () => {
    const parsed = parseToMidnight('Sat, Nov 25, 2026 • 6:00 PM - 9:00 PM');
    expect(parsed).not.toBeNull();
    expect(parsed.getFullYear()).toBe(2026);
    expect(parsed.getMonth()).toBe(10);
    expect(parsed.getDate()).toBe(25);
  });

  it('marks past single-day events with time ranges and synthetic 45-day expires_after as expired', () => {
    expect(isListingExpired({
      title: 'Holiday magic and family cheer in Georgina',
      category: 'community_events',
      event_start_date: '2026-11-25',
      expires_after: '2027-01-09',
      event_date_label: 'Nov 25, 2026 • 6:00 PM - 9:00 PM',
    }, dec1)).toBe(true);

    expect(isListingExpired({
      title: 'Community Market',
      category: 'markets',
      event_start_date: '2026-11-20',
      expires_after: '2027-01-04',
      event_date_label: 'Nov 20, 2026, 10 AM to 2 PM',
    }, dec1)).toBe(true);
  });

  it('marks past events whose date is only in event_date_label as expired even with synthetic expires_after', () => {
    expect(isListingExpired({
      title: 'Holiday magic and family cheer in Georgina',
      category: 'community_events',
      event_start_date: null,
      expires_after: '2027-01-09',
      event_date_label: 'Nov 25, 2026 • 7:00 PM',
    }, dec1)).toBe(true);
  });

  it('does not confuse date ordinals (Nov 1st, 2026) with monthly recurrence', () => {
    expect(isListingExpired({
      title: 'Autumn Gala',
      category: 'community_events',
      event_start_date: '2026-11-01',
      expires_after: '2026-12-16',
      event_date_label: 'Nov 1st, 2026 • 7:00 PM - 10:00 PM',
    }, dec1)).toBe(true);
  });

  it('marks past date-range labels and past_events category as expired', () => {
    expect(isListingExpired({
      title: 'November Craft Show',
      category: 'community_events',
      event_start_date: '2026-11-10',
      expires_after: '2026-12-25',
      event_date_label: 'Nov 10 - Nov 25, 2026',
    }, dec1)).toBe(true);

    expect(isListingExpired({
      title: 'Archived Event',
      category: 'past_events',
      event_start_date: '2026-12-10',
    }, dec1)).toBe(true);
  });

  it('preserves active upcoming events, recurring schedules, date ranges, dining specials, and news', () => {
    expect(isListingExpired({
      title: 'Retro Xmas Party',
      category: 'community_events',
      event_start_date: '2026-12-19',
      event_date_label: 'Dec 19, 2026 • 8:00 PM - 11:00 PM',
    }, dec1)).toBe(false);

    expect(isListingExpired({
      title: 'Taco Tuesday',
      category: 'dining',
      event_start_date: '2026-11-01',
      expires_after: '2027-01-15',
      event_date_label: 'Every Tuesday • 5:00 PM - 9:00 PM',
    }, dec1)).toBe(false);

    expect(isListingExpired({
      title: 'Holiday Lights Festival',
      category: 'community_events',
      date_type: 'date_range',
      event_start_date: '2026-11-20',
      expires_after: '2026-12-20',
      event_date_label: 'Nov 20 - Dec 20, 2026',
    }, dec1)).toBe(false);

    expect(isListingExpired({
      title: 'Mindful Making',
      category: 'workshops',
      event_start_date: '2026-11-19',
      expires_after: '2027-03-18',
      event_date_label: '3rd Thursday of every month',
    }, dec1)).toBe(false);

    expect(isListingExpired({
      title: 'Town Council Update',
      category: 'local_news',
      event_start_date: '2026-11-05',
    }, dec1)).toBe(false);
  });
});
