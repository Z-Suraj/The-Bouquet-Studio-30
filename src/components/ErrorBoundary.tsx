import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error?.message || 'Unexpected rendering error.' };
  }

  componentDidCatch(error: Error) {
    console.error('Captured component error:', error);
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }
      return (
        <div className="min-h-[240px] flex flex-col items-center justify-center rounded-2xl border border-[#D88CA0]/30 bg-[#FFF9FB] p-8 text-center">
          <p className="font-display text-xl text-[#512D3B]">Something went gently awry</p>
          <p className="mt-2 max-w-md text-sm text-[#512D3B]/70">{this.state.errorMessage}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, errorMessage: '' })}
            className="mt-4 rounded-full bg-[#C2185B] px-5 py-2 text-xs font-medium text-white hover:bg-[#a0134a] transition-colors"
          >
            Try Again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
