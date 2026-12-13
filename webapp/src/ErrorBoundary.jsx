import React from 'react';

// A crash anywhere must never leave a black page — and must never be
// hidden either: every boundary logs the error with its component stack
// (console: "[Netheraxia:<name>]"), and the visitor sees a comprehensible
// message with a manual retry. There is NO automatic reload: reloading
// hides the fault and used to show up as a black flash + "the background
// reloaded itself".
//
// Outer boundary (default): full-page card + retry.
// Inner boundary (soft): keeps the rest of the page alive. Pass a
// `fallback` node to show something instead of nothing, and `retryable`
// so the subtree can be remounted cleanly (one consistent state, no
// duplicated requests).
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false, msg: '', stack: '', retryKey: 0 };
  }

  static getDerivedStateFromError(error) {
    return { failed: true, msg: (error && error.message) || String(error) };
  }

  componentDidUpdate(prevProps) {
    // when the caller's resetKey changes (e.g. login state flipped), a
    // stuck error must clear by itself — no refresh needed
    if (this.props.resetKey !== undefined
        && prevProps.resetKey !== this.props.resetKey
        && this.state.failed) {
      this.retry();
    }
  }

  componentDidCatch(error, errorInfo) {
    const stack = (errorInfo && errorInfo.componentStack) || '';
    this.setState({ stack });
    try {
      console.error('[Netheraxia:' + (this.props.name || 'boundary') + ']', error, stack);
    } catch (e) {}
  }

  retry = () => {
    // full remount of the subtree under this boundary — one clean state
    this.setState((s) => ({ failed: false, msg: '', stack: '', retryKey: s.retryKey + 1 }));
  };

  render() {
    if (!this.state.failed) {
      return this.props.retryable
        ? <React.Fragment key={this.state.retryKey}>{this.props.children}</React.Fragment>
        : this.props.children;
    }
    if (this.props.soft) {
      if (this.props.fallback !== undefined) {
        return typeof this.props.fallback === 'function'
          ? this.props.fallback({ error: this.state.msg, retry: this.retry })
          : this.props.fallback;
      }
      return null;
    }
    return (
      <div className="nx-crash-fallback">
        <div className="nx-crash-card">
          <b>مشکلی پیش آمد</b>
          <span>بخشی از صفحه نتوانست بارگذاری شود؛ می‌توانی دوباره تلاش کنی.</span>
          {this.state.msg ? <span className="nx-crash-err">{this.state.msg}</span> : null}
          <button onClick={this.retry}>تلاش مجدد</button>
        </div>
      </div>
    );
  }
}
