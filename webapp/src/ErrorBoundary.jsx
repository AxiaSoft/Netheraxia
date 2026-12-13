import React from 'react';

// A crash anywhere must never leave a black page: one automatic reload
// (covers stale assets and transient faults), then a clean fallback UI.
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    try {
      if (!sessionStorage.getItem('nx_crash_reload')) {
        sessionStorage.setItem('nx_crash_reload', '1');
        setTimeout(() => {
          location.replace(location.pathname + '?nxr=' + Date.now());
        }, 400);
      }
    } catch (e) {}
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="nx-crash-fallback">
        <div className="nx-crash-card">
          <b>مشکلی پیش آمد</b>
          <span>صفحه به‌صورت خودکار دوباره بارگذاری می‌شود؛ اگر نشد دکمه‌ی زیر را بزن.</span>
          <button onClick={() => location.reload()}>بارگذاری مجدد</button>
        </div>
      </div>
    );
  }
}
