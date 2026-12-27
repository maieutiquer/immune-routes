import { Component, type ReactNode, type RefObject } from "react";

import { Button } from "@/components/ui/button";

type Props = {
  root: RefObject<HTMLElement | null>;
  // Names what is drawn. A failed drawing gets a fresh start when it changes.
  scene: string;
  report: () => void;
  children: ReactNode;
};

type State = {
  failed: boolean;
  // The scene that failed, and the scene for which the reader tried again.
  scene: string | undefined;
  retried: string | undefined;
};

// A drawing that fails must not take the lesson, its steps or its quiz along.
export class DrawingBoundary extends Component<Props, State> {
  override state: State = {
    failed: false,
    scene: undefined,
    retried: undefined,
  };

  static getDerivedStateFromError() {
    return { failed: true, scene: undefined };
  }

  // React calls this straight after an error, too. Note the scene that failed
  // then, so only a later one clears it. Clearing it at once would hand the
  // error to the page.
  static getDerivedStateFromProps({ scene }: Props, state: State) {
    const failed = state.failed && (state.scene ?? scene) === scene;
    return {
      failed,
      scene: failed ? scene : undefined,
      retried: state.retried === scene ? scene : undefined,
    };
  }

  override componentDidCatch() {
    this.props.report();
  }

  override componentDidUpdate(_last: Props, before: State) {
    // The button that was pressed is gone.
    if (
      before.failed &&
      !this.state.failed &&
      this.state.retried &&
      document.activeElement === document.body
    )
      this.props.root.current?.focus({ preventScroll: true });
  }

  override render() {
    const { scene, children } = this.props;
    const { failed, retried } = this.state;
    if (!failed) return children;
    return (
      <div className="viewport" data-view="error">
        <div className="grid max-w-80 justify-items-center gap-3 px-4 text-center">
          <p role="alert" className="m-0">
            {retried
              ? "The picture still won’t open. You can carry on without it."
              : "We couldn’t show this picture. The rest of the page still works."}
          </p>
          <Button
            variant="outline"
            className="w-auto px-5"
            onClick={() => this.setState({ failed: false, retried: scene })}
          >
            Try again
          </Button>
        </div>
      </div>
    );
  }
}
