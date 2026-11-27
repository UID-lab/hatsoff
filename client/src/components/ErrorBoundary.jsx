import { Component } from 'react';

/** Shows a message instead of a blank page if a component crashes. */
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Page crashed:', error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="mx-auto max-w-xl px-6 py-24 text-center">
        <h1 className="text-2xl font-bold">Something went wrong</h1>
        <p className="mt-3 text-slate-500">{String(this.state.error.message || this.state.error)}</p>
        <a href="/" className="btn-primary mt-8">Reload</a>
      </div>
    );
  }
}
