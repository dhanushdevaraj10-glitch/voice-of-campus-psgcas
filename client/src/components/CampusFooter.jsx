import React from 'react';
import { ExternalLink } from 'lucide-react';

const QUICK_LINKS = [
  { label: 'College Calendar', href: 'https://www.psgcas.ac.in/documents/academics/Academic%20Calendar-2026-2027.pdf' },
  { label: 'College Magazine', href: 'https://www.psgcas.ac.in/documents/Magazine/CASMAG-2025-26.pdf' },
  { label: 'Magazine', href: 'https://www.psgcas.ac.in/psylens/' },
  { label: 'Leave Application – Aided', href: 'https://www.psgcas.ac.in/documents/Application%20Forms/applicationforleave_aidedstaff.pdf' },
  { label: 'Ph.D Research – Semester Progress Report', href: 'https://www.psgcas.ac.in/documents/Application%20Forms/Ph.D_Research_Semester_Progress_Report.pdf' },
  { label: 'Code of Conduct', href: 'https://www.psgcas.ac.in/documents/Application%20Forms/code_of_conduct.pdf' },
  { label: 'Grievance & Redressal', href: 'https://forms.gle/CWAmBpjf5hHmRDQ27' },
  { label: 'ICC', href: 'https://www.psgcas.ac.in/documents/ICC/Internal%20Complaint%20Committee.pdf' },
];

const MAPS_URL = 'https://www.google.com/maps/search/?api=1&query=PSG+College+of+Arts+and+Science+Coimbatore';
const MAPS_EMBED_URL =
  'https://maps.google.com/maps?q=PSG%20College%20of%20Arts%20%26%20Science%2C%20Civil%20Aerodrome%20Post%2C%20Coimbatore%20-%20641014&t=&z=14&ie=UTF8&iwloc=&output=embed';

export function CampusFooter() {
  return (
    <footer className="campus-footer">
      <div className="campus-footer-inner">
        <div className="footer-col">
          <div className="footer-heading">Address:</div>
          <p className="footer-text">
            PSG College of Arts &amp; Science, Civil
            <br />
            Aerodrome Post, Coimbatore – 641 014
          </p>

          <div className="footer-heading" style={{ marginTop: 18 }}>Phone:</div>
          <p className="footer-text">
            <a href="tel:04224303300" className="footer-plain-link">
              0422-4303300
            </a>
          </p>

          <div className="footer-heading" style={{ marginTop: 18 }}>Email:</div>
          <p className="footer-text">
            <a href="mailto:principal@psgcas.ac.in" className="footer-plain-link">
              principal@psgcas.ac.in
            </a>
          </p>
        </div>

        <div className="footer-col">
          <div className="footer-heading">Quick Links</div>
          <ul className="footer-links-list">
            {QUICK_LINKS.map((item) => (
              <li key={item.label}>
                <a href={item.href} target="_blank" rel="noreferrer" className="footer-quick-link">
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div className="footer-col">
          <div className="footer-heading" style={{ fontSize: 16 }}>Follow Us:</div>
          <div className="footer-socials">
            <a
              href="https://www.instagram.com/psgcas_cbe/"
              target="_blank"
              rel="noreferrer"
              aria-label="Instagram"
              title="Instagram"
              className="social-btn social-ig"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="2" width="20" height="20" rx="5" />
                <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
              </svg>
            </a>
            <a
              href="https://www.youtube.com/@psgcaslive"
              target="_blank"
              rel="noreferrer"
              aria-label="YouTube"
              title="YouTube"
              className="social-btn social-yt"
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor">
                <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8zM9.7 15.5V8.5l6.2 3.5-6.2 3.5z" />
              </svg>
            </a>
            <a
              href="https://www.linkedin.com/school/psg-college-of-arts-and-science/"
              target="_blank"
              rel="noreferrer"
              aria-label="LinkedIn"
              title="LinkedIn"
              className="social-btn social-li"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
              </svg>
            </a>
            <a
              href="https://www.facebook.com/profile.php?id=61587482996250"
              target="_blank"
              rel="noreferrer"
              aria-label="Facebook"
              title="Facebook"
              className="social-btn social-fb"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
              </svg>
            </a>
          </div>

          <div className="footer-map-wrap">
            <iframe
              title="PSG College of Arts & Science Location Map"
              src={MAPS_EMBED_URL}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="footer-map-iframe"
            />
            <a
              href={MAPS_URL}
              target="_blank"
              rel="noreferrer"
              className="footer-map-open-btn"
            >
              <span>Open in Maps</span>
              <ExternalLink size={12} />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
