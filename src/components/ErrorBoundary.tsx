import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[F3DN ErrorBoundary]', error, info.componentStack);
  }

  override render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <section className="min-h-[50vh] grid place-items-center p-6" role="alert">
        <div className="f3-surface rounded-2xl p-6 max-w-md w-full space-y-3">
          <p className="f3-eyebrow m-0">F3DN · Recovery</p>
          <h2 className="f3-display text-2xl m-0">Something went wrong</h2>
          <p className="text-sm m-0" style={{ color: 'var(--fg-muted)' }}>
            The interface recovered safely. Try reloading this section.
          </p>
          <button
            type="button"
            className="f3-btn f3-btn-primary"
            onClick={() => this.setState({ hasError: false })}
          >
            Reload
          </button>
        </div>
      </section>
    );
  }
}
