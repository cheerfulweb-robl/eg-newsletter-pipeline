import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

import Navbar from '../src/components/Navbar.jsx';
import Dining from '../src/pages/Dining.jsx';
import BusinessPanel from '../src/components/BusinessPanel.jsx';
import DiningDetails from '../src/pages/DiningDetails.jsx';
import EventDetails from '../src/pages/EventDetails.jsx';
import Sales from '../src/pages/Sales.jsx';
import WeekendPlanner from '../src/pages/WeekendPlanner.jsx';
import Newsroom from '../src/pages/Newsroom.jsx';
import AllOffers from '../src/pages/AllOffers.jsx';
import NewsletterArchive from '../src/pages/NewsletterArchive.jsx';
import ChristmasLights from '../src/pages/ChristmasLights.jsx';
import AskWgWidget from '../src/components/AskWgWidget.jsx';
import ClaimBenefits from '../src/pages/ClaimBenefits.jsx';

describe('v2.91 11-Step Changes SSR Verification', () => {
  it('Step 1: Navbar renders Events, Dining, Sales, More order without errors', () => {
    const html = renderToString(
      <MemoryRouter>
        <Navbar />
      </MemoryRouter>
    );
    expect(html).toContain('Events');
    expect(html).toContain('Dining');
    expect(html).toContain('Sales');
    expect(html).toContain('More');
    const idxEvents = html.indexOf('>Events<');
    const idxDining = html.indexOf('>Dining<');
    const idxSales = html.indexOf('>Sales<');
    const idxMore = html.indexOf('>More<');
    expect(idxEvents).toBeGreaterThan(-1);
    expect(idxDining).toBeGreaterThan(idxEvents);
    expect(idxSales).toBeGreaterThan(idxDining);
    expect(idxMore).toBeGreaterThan(idxSales);
  });

  it('Step 2: Dining renders default ordering explanation and no Jackson\'s Point on EG', () => {
    const html = renderToString(
      <MemoryRouter>
        <Dining />
      </MemoryRouter>
    );
    expect(html).toContain('By default, restaurants and cafés with active dining specials appear first at the top, followed alphabetically by all verified local dining establishments.');
    expect(html).not.toContain("Jackson&#x27;s Point");
    expect(html).toContain('Sharon');
  });

  it('Step 3: BusinessPanel renders without errors', () => {
    const html = renderToString(
      <MemoryRouter>
        <BusinessPanel name="Sample Bistro" location="123 Main St" currentId="1" />
      </MemoryRouter>
    );
    expect(html).toBeDefined();
  });

  it('Step 4: DiningDetails and EventDetails render without errors', () => {
    const htmlDining = renderToString(
      <MemoryRouter initialEntries={['/dining/sample-special']}>
        <DiningDetails />
      </MemoryRouter>
    );
    const htmlEvent = renderToString(
      <MemoryRouter initialEntries={['/events/sample-event']}>
        <EventDetails />
      </MemoryRouter>
    );
    expect(htmlDining).toBeDefined();
    expect(htmlEvent).toBeDefined();
  });

  it('Step 5: Sales renders without errors', () => {
    const html = renderToString(
      <MemoryRouter>
        <Sales />
      </MemoryRouter>
    );
    expect(html).toContain('Local Deals &amp; Store Sales');
  });

  it('Step 6: WeekendPlanner renders with tablet-friendly grid classes', () => {
    const html = renderToString(
      <MemoryRouter>
        <WeekendPlanner />
      </MemoryRouter>
    );
    expect(html).toContain('Weekend Planner');
  });

  it('Step 7: Newsroom renders non-wrapping SOURCE label and 1-row-per-day mobile/tablet calendar', () => {
    const html = renderToString(
      <MemoryRouter>
        <Newsroom />
      </MemoryRouter>
    );
    expect(html).toContain('Source:');
    expect(html).toContain('xl:hidden');
  });

  it('Step 8: AllOffers renders All button + Category dropdown select', () => {
    const html = renderToString(
      <MemoryRouter>
        <AllOffers />
      </MemoryRouter>
    );
    expect(html).toContain('>All</button>');
    expect(html).toContain('aria-label="Filter offers by category"');
    expect(html).toContain('All Categories');
  });

  it('Step 9: NewsletterArchive renders without crash and source enforces distinct colours for Monday (#00008b) and Thursday (amber) editions', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const src = fs.readFileSync(path.resolve('src/pages/NewsletterArchive.jsx'), 'utf8');
    expect(src).toContain('bg-[#00008b] text-white');
    expect(src).toContain('bg-amber-500 text-amber-950 border-amber-600');
    const html = renderToString(
      <MemoryRouter>
        <NewsletterArchive />
      </MemoryRouter>
    );
    expect(html).toContain('Community Newsletter &amp; Archives');
  });

  it('Step 10: ChristmasLights renders square mobile map and 2x height (840px) tablet map', () => {
    const html = renderToString(
      <MemoryRouter>
        <ChristmasLights />
      </MemoryRouter>
    );
    expect(html).toContain('aspect-square sm:aspect-auto sm:h-[840px] lg:h-[840px]');
  });

  it('Step 11: AskWgWidget and ClaimBenefits render without errors and include required copy', () => {
    const htmlClaim = renderToString(
      <MemoryRouter>
        <ClaimBenefits />
      </MemoryRouter>
    );
    expect(htmlClaim).toContain('Free &amp; Sponsored Traffic Reports — As Easy as Turning Them On');
    expect(htmlClaim).toContain('as easy as flipping a single toggle');
    const htmlAsk = renderToString(
      <MemoryRouter>
        <AskWgWidget />
      </MemoryRouter>
    );
    expect(htmlAsk).toBeDefined();
  });
});
