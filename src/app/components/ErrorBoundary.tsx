import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from '@/app/components/ui';

interface Props {
  children: ReactNode;
  /** Short description of the area, shown in the fallback. */
  area: string;
}

interface State {
  error: Error | null;
}

/** Keeps one broken panel from taking the whole editor down. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`[${this.props.area}]`, error, info.componentStack);
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="m-4 flex flex-col gap-2 rounded-md border border-danger/40 bg-danger/10 p-4 text-sm">
        <span className="font-medium">The {this.props.area} ran into a problem.</span>
        <code className="text-xs break-words text-muted">{this.state.error.message}</code>
        <Button size="sm" variant="outline" className="self-start" onClick={() => this.setState({ error: null })}>
          Try again
        </Button>
      </div>
    );
  }
}
