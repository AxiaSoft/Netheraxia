import React from 'react';

// A crash anywhere must never leave a black page or a reload loop.
//
// Outer boundary (default): one automatic reload per 30s window — a
// transient fault heals silently; a persistent one shows a clean card
// with a working reload button (no repeated messages between reloads).
// Inner boundary (soft): swallows a subtree crash (a modal, the teams
// grid) so the rest of the page keeps working.
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false, msg: '' };
  }

  static getDerivedStateFromError(error) {
    return { failed: true, msg: (error && error.message) || String(error) };
  }

  componentDidCatch(error) {
    try { console.error('[Netheraxia]', error); } catch (e) {}
    if (this.props.soft) return;
    try {
      const last = Number(sessionStorage.getItem('nx_crash_at') || 0);
      const now = Date.now();
      if (now - last > 30000) {
        sessionStorage.setItem('nx_crash_at', String(now));
        setTimeout(() => {
          location.replace(location.pathname + '?nxr=' + now);
        }, 500);
      }
    } catch (e) {}
  }

  render() {
    if (!this.state.failed) return this.props.children;
    if (this.props.soft) return this.props.fallback !== undefined ? this.props.fallback : null;
    return (
      <div className="nx-crash-fallback">
        <div className="nx-crash-card">
          <b>مشکلی پیش آمد</b>
          <span>صفحه به‌صورت خودکار دوباره بارگذاری می‌شود؛ اگر نشد دکمه‌ی زیر را بزن.</span>
          {this.state.msg ? <span className="nx-crash-err">{this.state.msg}</span> : null}
          <button onClick={() => {
            try { sessionStorage.removeItem('nx_crash_at'); } catch (e) {}
            location.reload();
          }}>بارگذاری مجدد</button>
        </div>
      </div>
    );
  }
}
