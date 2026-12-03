import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

/*
 * FOOTER:
 * Standardized 4-column footer across public pages.
 * Accordions are collapsed by default on mobile & tablet (< 1024px) and open on desktop.
 */
export default function Footer() {
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(min-width: 1024px)');
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener ? mq.addEventListener('change', sync) : mq.addListener(sync);
    return () => (mq.removeEventListener ? mq.removeEventListener('change', sync) : mq.removeListener(sync));
  }, []);
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div className="footer-grid">
          {/* Column 1: Welcome East Gwillimbury */}
          <div className="footer-col">
            <Link to="/">
              <img
                src="/welcomeeg-logo-footer.png"
                alt="Welcome East Gwillimbury"
                className="footer-logo"
                onError={(e) => {
                  e.target.onerror = null;
                  e.target.style.display = 'none';
                }}
              />
            </Link>
            <p className="footer-desc">
              Connecting community, newcomers, and local businesses across East Gwillimbury in Holland Landing, Mount Albert, Queensville, Sharon, Ontario.
            </p>
            <div className="footer-briefing-box">
              <span className="footer-briefing-title">Weekly Community Briefing</span>
              <p className="footer-briefing-desc">
                Both Monday (Mon–Fri) &amp; Thursday (this coming &amp; next weekend, Fri–Sun) editions.
              </p>
            </div>
            <div style={{ marginTop: '12px' }}>
              <Link to="/weather" className="footer-weather-btn">
                <span>☀️ East Gwillimbury Waterfront</span>
                <span>•</span>
                <span style={{ color: '#fbbf24' }}>7-Day Forecast &rarr;</span>
              </Link>
            </div>
          </div>

          {/* Column 2: Community & Calendars */}
          <div className="footer-col">
            <details className="footer-accordion" open={isDesktop}>
              <summary className="footer-heading">
                <span>📅 Community &amp; Calendars</span>
                <span className="footer-accordion-icon">▼</span>
              </summary>
              <ul className="footer-links">
                <li><Link to="/events">📅 6-Week Events Calendar</Link></li>
                <li><a href="/news/newsroom.html" style={{ color: '#93c5fd', fontWeight: 700 }}>📰 90-Day Newsroom Calendar &rarr;</a></li>
                <li><Link to="/weather">☀️ 7-Day Community Weather</Link></li>
                <li><Link to="/subscribe" style={{ color: '#fde047', fontWeight: 800 }}>📬 Weekly Briefing &rarr;</Link></li>
                <li><Link to="/newsletter">📰 Past Newsletter Archive</Link></li>
                <li><a href="https://www.facebook.com/profile.php?id=61596811137693" target="_blank" rel="noopener noreferrer">📘 Follow us on Facebook</a></li>
              </ul>
            </details>
          </div>

          {/* Column 3: Submissions */}
          <div className="footer-col">
            <details className="footer-accordion" open={isDesktop}>
              <summary className="footer-heading">
                <span>🏪 Submissions</span>
                <span className="footer-accordion-icon">▼</span>
              </summary>
              <ul className="footer-links">
                <li><Link to="/my-submissions" style={{ color: '#fde047', fontWeight: 800 }}>🏪 My Submissions &rarr;</Link></li>
                <li><Link to="/submit-event">📅 Submit an Event</Link></li>
                <li><Link to="/submission?tab=dining">🍽️ Submit a Dining Special</Link></li>
                <li><Link to="/submission?tab=sales">🏷️ Submit a Sale</Link></li>
                <li><a href="/hamper/">🎁 Welcome Hamper for New Residents</a></li>
                <li><Link to="/directory">🏢 Business Directory</Link></li>
              </ul>
            </details>
          </div>

          {/* Column 4: Portals & Administration */}
          <div className="footer-col">
            <details className="footer-accordion" open={isDesktop}>
              <summary className="footer-heading">
                <span>🔐 Accounts &amp; Legal</span>
                <span className="footer-accordion-icon">▼</span>
              </summary>
              <ul className="footer-links">
                <li><Link to="/login" style={{ color: '#60a5fa', fontWeight: 800 }}>🔐 All Accounts Sign In &rarr;</Link></li>
                <li><a href="/staff/admin-approvals.html">🛡️ Admin &amp; Staff Operations</a></li>
                <li><Link to="/knowledge-base">❓ Help Center &amp; FAQ</Link></li>
                <li><Link to="/terms">📜 Terms of Service</Link></li>
                <li><Link to="/privacy">🔒 Privacy Policy</Link></li>
                <li><Link to="/corrections">⚖️ Statement of Corrections</Link></li>
                <li><Link to="/press">📢 Pressroom &amp; Citations</Link></li>
              </ul>
            </details>
          </div>
        </div>

        {/* Bottom Copyright Row */}
        <div className="footer-bottom-row">
          <div>&copy; 2026 Welcome East Gwillimbury. Verified community events, independent dining, store deals, and resident digital perks. We are not responsible for errors or omissions.</div>
          <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
            <Link to="/terms">Terms of Service</Link>
            <Link to="/privacy">Privacy Policy</Link>
            <Link to="/corrections">Corrections</Link>
            <Link to="/directory">A—Z Directory</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
