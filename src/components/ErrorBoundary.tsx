import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected error occurred.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B0D12] text-[#ECE6D8] flex items-center justify-center p-6">
          <div className="max-w-md w-full p-6 rounded-xl bg-[#151A24] border border-[#DC2626]/50 space-y-4">
            <h1 className="font-display text-xl font-bold text-[#F0CF65]">
              Citadel Command Interrupted
            </h1>
            <p className="text-xs text-[#989EA9] leading-relaxed break-words">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              className="px-4 py-2 rounded-lg bg-[#D4AF37] text-[#0B0D12] text-xs font-semibold cursor-pointer"
            >
              Restore War Room
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
