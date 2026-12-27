import { Component, createRef, type ReactNode } from "react";

import { Button } from "@/components/ui/button";

type Props = {
  // Where the drawing sits, by the ID that takes focus after a recovery.
  place: "atlas" | "reading";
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
  private button = createRef<HTMLButtonElement>();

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

  private retry = () => {
    this.setState({ failed: false, retried: this.props.scene }, this.settle);
  };

  // Runs once the drawing is back or has failed again.
  private settle = () => {
    this.setState(
      // A later failure after a recovery is a new one.
      ({ failed }) => (failed ? null : { retried: undefined }),
      () => {
        // React replaced the button that was pressed.
        if (document.activeElement !== document.body) return;
        const next =
          this.button.current ?? document.getElementById(this.props.place);
        // The canvas can be taller than the screen. The heading can be off it.
        next?.focus({ preventScroll: this.props.place === "atlas" });
      },
    );
  };

  override render() {
    const { place, children } = this.props;
    const { failed, retried } = this.state;
    if (!failed) return children;
    return (
      <div
        className={place === "atlas" ? "viewport" : "my-4 grid"}
        data-view="error"
      >
        <div className="grid max-w-80 justify-items-center gap-3 justify-self-center px-4 text-center">
          <p role="alert" className="m-0">
            {retried
              ? "The picture still won’t open. You can carry on without it."
              : "We couldn’t show this picture. The rest of the page still works."}
          </p>
          <Button
            ref={this.button}
            type="button"
            variant="outline"
            className="w-auto px-5"
            onClick={this.retry}
          >
            Try again
          </Button>
        </div>
      </div>
    );
  }
}
