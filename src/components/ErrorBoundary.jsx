import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

/**
 * Prevents any transient rendering error inside a workspace view from crashing
 * the entire app — shows a clean recovery card with the error details.
 */
export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || 'Unexpected rendering error.',
    };
  }

  componentDidCatch(error) {
    console.error('Red Keep view error caught by ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            height: '100%',
            display: 'grid',
            placeItems: 'center',
            padding: 24,
            background: 'var(--bg-abyss)',
          }}
        >
          <div
            className="rk-panel-card"
            style={{
              maxWidth: 440,
              padding: 22,
              gap: 12,
              textAlign: 'center',
              alignItems: 'center',
              borderColor: 'var(--border-crimson)',
            }}
          >
            <AlertTriangle size={24} style={{ color: '#df8078' }} />
            <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)' }}>
              Something glitched in this view
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5, wordBreak: 'break-word' }}>
              {this.state.message}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <button
                type="button"
                className="rk-btn rk-btn-primary"
                onClick={() => this.setState({ hasError: false, message: '' })}
              >
                <RotateCcw size={13} /> Reload View
              </button>
              <button
                type="button"
                className="rk-btn"
                onClick={() => window.location.reload()}
              >
                Refresh App
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
