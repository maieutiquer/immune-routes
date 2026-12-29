import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

import { AccountError, getAccount, request } from "./account-request";
import {
  deviceProgress,
  key,
  type Operation,
  UnreadableProgress,
} from "./guest-progress";
import {
  applyProgress,
  type Attempt,
  attemptFits,
  catalogVersion,
  isSavedProgress,
  type Progress,
  type ProgressChange,
  type SavedProgress,
} from "./progress";

const endpoint = "/api/account?progress";
const guest = "guest";
const emptyVisit: SavedProgress = {
  generation: "",
  baseline: catalogVersion,
  seen: {},
  journeys: {},
};

async function sync(owner: string, operation?: Operation) {
  if (owner === guest) return deviceProgress(operation);
  const response = await request(
    endpoint,
    AbortSignal.timeout(10000),
    operation,
    owner,
  );
  const data: unknown = await response.json();
  if (data !== null && !isSavedProgress(data))
    throw new Error("Invalid progress response");
  return data;
}

type Snapshot = {
  owner: string;
  data: SavedProgress | null;
  error?: string;
  unreadable?: string;
};
type ProgressControls = {
  reader: string | null;
  // Take an attempt when an answer is sent and hand it back if it was right.
  attempt: () => Attempt;
  complete: (attempt: Attempt, change: ProgressChange) => void;
  visits: Progress | null;
  data: Progress | null;
  record: (change: ProgressChange) => void;
  settings: React.ReactNode;
};

export function useProgress(owner: string | null): ProgressControls {
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [saving, setSaving] = useState(false);
  const changedRef = useRef(false);
  const epoch = useRef(0);
  const known = useRef<{ owner: string; generation?: string | undefined }>(
    null,
  );
  const queue = useRef(Promise.resolve());
  const confirmed = useRef<Snapshot | null>(null);
  const current = owner && owner === snapshot?.owner ? snapshot : null;
  const data = current?.data ?? null;
  const generation = data?.generation;

  // Temporary visits never enter the sync queue or become the seed for
  // a saved history. Drop them on a reader switch or when saving starts.
  const [temporary, setTemporary] = useState<{
    owner: string;
    data: SavedProgress;
  }>();
  if (temporary && (data || (owner && owner !== temporary.owner)))
    setTemporary(undefined);
  const visits =
    data ??
    (owner && temporary?.owner === owner
      ? temporary.data
      : current
        ? emptyVisit
        : null);

  // Serialize writes so fast navigation cannot undo the newest checkpoint.
  // Never send guest data or a full client-authored snapshot to an account.
  const submit = useMemo(() => {
    return (op?: Operation) => {
      if (!owner) return;
      const setting = op && "action" in op;
      queue.current = queue.current.then(async () => {
        try {
          // A step change and its reading effect can describe the same visit.
          // Compare when the write reaches the queue, after earlier saves.
          const saved = confirmed.current;
          // Clearing or restarting saved progress outdates changes behind it.
          if (
            op &&
            "change" in op &&
            saved?.owner === owner &&
            saved.data?.generation !== op.generation
          )
            return;
          if (
            op &&
            "change" in op &&
            saved?.owner === owner &&
            saved.data &&
            applyProgress(saved.data, op.change) === saved.data
          )
            return;
          const result = await sync(owner, op);
          const last = known.current;
          if (last?.owner === owner && last.generation !== result?.generation)
            epoch.current++;
          known.current = { owner, generation: result?.generation };
          confirmed.current = { owner, data: result };
          setSnapshot(confirmed.current);
        } catch (error) {
          confirmed.current = null;
          if (
            error instanceof AccountError &&
            [401, 412, 409].includes(error.status)
          ) {
            setSnapshot({
              owner,
              data: null,
              error: "Progress settings changed. Reload before saving again.",
            });
          } else if (error instanceof UnreadableProgress) {
            setSnapshot({
              owner,
              data: null,
              unreadable: error.raw,
              error:
                "We can’t read the progress saved in this browser and haven’t changed it. It may be damaged or from a newer version of the atlas. Try again later, or erase it to start saving again.",
            });
          } else {
            setSnapshot((previous) => ({
              owner,
              data: previous?.owner === owner ? previous.data : null,
              error:
                owner === guest
                  ? "Progress storage is unavailable. Check this browser’s site settings."
                  : "Couldn’t sync progress. Check your connection and reload.",
            }));
          }
        } finally {
          if (setting) setSaving(false);
        }
      });
    };
  }, [owner]);

  useEffect(() => {
    submit();
    if (owner !== guest) return;
    const updated = (event: StorageEvent) => {
      if (event.key === null || event.key === key) submit();
    };
    const restore = () => submit();
    window.addEventListener("storage", updated);
    window.addEventListener("pageshow", restore);
    return () => {
      window.removeEventListener("storage", updated);
      window.removeEventListener("pageshow", restore);
    };
  }, [owner, submit]);

  // Only buffer visits for an identified owner while the initial opt-in
  // request is pending. Another reader or a disabled response drops the buffer.
  // Rechecking the account clears the owner for a moment, so wait for a name.
  const pending = useRef<ProgressChange[]>([]);
  const loading = !!owner && !current;
  const buffered = useRef(owner);
  useEffect(() => {
    if (!owner || buffered.current === owner) return;
    pending.current = [];
    buffered.current = owner;
  }, [owner]);
  useEffect(() => {
    if (!owner || loading) return;
    const changes = pending.current;
    pending.current = [];
    if (generation) {
      for (const change of changes) submit({ generation, change });
    }
  }, [owner, loading, generation, submit]);
  const record = useMemo(
    () => (change: ProgressChange) => {
      if (generation) submit({ generation, change });
      else if (owner) {
        if (loading) pending.current.push(change);
        setTemporary((previous) => {
          const prior = previous?.owner === owner ? previous.data : emptyVisit;
          const next = applyProgress(prior, change);
          return prior === next ? previous : { owner, data: next };
        });
      }
    },
    [loading, generation, submit, owner],
  );

  // Outlives the quiz, because the reader can start another journey while the
  // page is still checking the account.
  const completed = useRef<{ attempt: Attempt; change: ProgressChange }[]>([]);
  const settle = useMemo(
    () => () => {
      const now = { owner, loading, generation, epoch: epoch.current };
      completed.current = completed.current.filter(({ attempt, change }) => {
        const fit = attemptFits(attempt, now);
        if (fit === "keep") record(change);
        return fit === "wait";
      });
    },
    [owner, loading, generation, record],
  );
  useEffect(settle, [settle]);

  // Runs after the panel has taken focus. Forget the request once it is done,
  // or as soon as the reader moves to another control.
  useEffect(() => {
    if (!saving) {
      changedRef.current = false;
      return;
    }
    const moved = () => {
      changedRef.current = false;
    };
    document.addEventListener("focusin", moved);
    return () => document.removeEventListener("focusin", moved);
  }, [saving, snapshot]);

  const settings = current && (
    <ProgressSetting
      key={generation ?? current.unreadable ?? current.owner}
      current={current}
      changedRef={changedRef}
      submit={(op) => {
        changedRef.current = true;
        setSaving(true);
        submit(op);
      }}
      saving={saving}
    />
  );
  return {
    data,
    visits,
    record,
    settings,
    reader: owner,
    attempt: () => ({ owner, loading, generation, epoch: epoch.current }),
    complete: (attempt, change) => {
      completed.current.push({ attempt, change });
      settle();
    },
  };
}

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

function ProgressSetting({
  current,
  changedRef,
  submit,
  saving,
}: {
  current: Snapshot;
  // Outlives this panel, which is replaced when a history starts or ends.
  changedRef: React.RefObject<boolean>;
  submit: (operation: Operation) => void;
  saving: boolean;
}) {
  const [confirm, setConfirm] = useState(false);
  const status = useRef<HTMLParagraphElement>(null);
  const question = useRef<HTMLParagraphElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const cancelled = useRef(false);
  // Each choice removes or disables the button just pressed. Move to the text
  // that replaced it, unless the reader has already gone elsewhere.
  useEffect(() => {
    if (document.activeElement !== document.body) return;
    if (confirm) question.current?.focus();
    else if (cancelled.current) opener.current?.focus();
    cancelled.current = false;
  }, [confirm]);
  useEffect(() => {
    if (saving || !changedRef.current) return;
    if (document.activeElement === document.body) status.current?.focus();
  }, [changedRef, saving]);
  const local = current.owner === guest;
  const data = current.data;
  const generation = data?.generation;
  const clear: Operation | null = generation
    ? { action: "clear", generation }
    : current.unreadable !== undefined
      ? { action: "erase", raw: current.unreadable }
      : null;
  return (
    <section className="my-4 rounded-xl border border-border bg-secondary p-4 text-sm leading-relaxed text-secondary-foreground">
      <strong className="block text-foreground">Learning progress</strong>
      <p ref={status} tabIndex={-1} className={"my-2 " + focusRing}>
        {data
          ? local
            ? "Saving in this browser. Anyone using it as a guest can see your progress."
            : "Progress syncs automatically across your devices."
          : local
            ? "Visits reset on reload. Save future progress in this browser for all guests using it."
            : "Visits reset on reload. Sync future progress across your devices. Guest history stays separate."}{" "}
        {!data &&
          "Includes topics, diagrams, journey steps and quizzes you open. "}
        Quiz answers are never saved.
      </p>
      {current.error && <p role="alert">{current.error}</p>}
      {clear ? (
        confirm ? (
          <>
            <p ref={question} tabIndex={-1} className={focusRing}>
              {generation ? "Stop saving and erase" : "Erase"}{" "}
              {local
                ? "guest progress in this browser"
                : "progress from this account"}
              ? This cannot be undone.
            </p>
            <div className="flex flex-wrap gap-4">
              <Button
                type="button"
                variant="link"
                disabled={saving}
                onClick={() => {
                  setConfirm(false);
                  submit(clear);
                }}
              >
                Erase progress
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  cancelled.current = true;
                  setConfirm(false);
                }}
              >
                Cancel
              </Button>
            </div>
          </>
        ) : (
          <Button
            ref={opener}
            type="button"
            variant="link"
            disabled={saving}
            onClick={() => setConfirm(true)}
          >
            {generation ? "Stop and clear progress" : "Erase saved progress"}
          </Button>
        )
      ) : (
        <Button
          type="button"
          variant="link"
          disabled={saving || !!current.error}
          onClick={() => submit({ action: "enable" })}
        >
          {local
            ? "Remember progress on this device"
            : "Turn on automatic sync"}
        </Button>
      )}
    </section>
  );
}

// The public guide has no account dialog. Resolve the cookie before reading
// either store and discard the displayed history when another tab signs out.
export function useGuideProgress(accountsEnabled = true) {
  const [owner, setOwner] = useState<string | null>(null);
  useEffect(() => {
    if (!accountsEnabled) return;
    let active: AbortController | undefined;
    function refresh() {
      setOwner(null);
      active?.abort();
      const controller = new AbortController();
      active = controller;
      void getAccount(controller.signal)
        .then((result) => {
          if (!controller.signal.aborted) setOwner(result.sessionTag ?? guest);
        })
        .catch(() => {
          /* The guide remains available without private data. */
        });
    }
    refresh();
    const channel =
      typeof BroadcastChannel === "undefined"
        ? null
        : new BroadcastChannel("immune-routes:account");
    if (channel) channel.onmessage = refresh;
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      active?.abort();
      channel?.close();
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [accountsEnabled]);
  return useProgress(accountsEnabled ? owner : guest);
}
