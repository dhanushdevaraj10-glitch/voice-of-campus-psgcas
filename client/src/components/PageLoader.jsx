import React from 'react';

export function PageLoader({ message = 'Loading Voice of Campus...', overlay = false, exiting = false }) {
  const classes = ['page-loader-backdrop'];
  if (overlay) classes.push('is-overlay');
  if (exiting) classes.push('is-exiting');

  return (
    <div className={classes.join(' ')} role="status" aria-live="polite">
      <div className="page-loader-card">
        <div className="logo-orbit-wrap">
          <div className="logo-orbit-pulse" aria-hidden="true" />
          <div className="logo-orbit-ring" aria-hidden="true" />
          <div className="logo-orbit-ring-inner" aria-hidden="true" />
          <img src="/psg-cas-logo.png" alt="PSG College of Arts & Science" className="page-loader-logo" />
        </div>
        <div className="page-loader-title">Voice of Campus</div>
        <div className="page-loader-subtitle">{message}</div>
      </div>
    </div>
  );
}
