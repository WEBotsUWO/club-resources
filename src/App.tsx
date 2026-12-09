import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Download,
  ExternalLink,
  Github,
  LockKeyhole,
  LogOut,
  Redo2,
  RefreshCw,
  Save,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import Chart from "./Chart";
import Editor from "./Editor";
import {
  connectEditor,
  loadSnapshot,
  publishChart,
  type EditorSession,
} from "./github";
import {
  CLUB_LABELS,
  REPOSITORY,
  chartPath,
  chartValidationError,
  readChart,
  clubFromPath,
  siteRoot,
  validateChart,
  validateDraft,
  type ChartData,
} from "./model";

const weBotsLogo = new URL("./assets/we-bots-mark.png", import.meta.url).href;
const chrcLogo = new URL("./assets/chrc-logo.png", import.meta.url).href;
const club = clubFromPath(window.location.pathname);
const label = CLUB_LABELS[club];
const root = siteRoot(window.location.pathname);
const params = new URLSearchParams(window.location.search);
const embed = params.get("embed") === "1";
const previewMode = params.get("preview") === "1";
const previewSuffix = previewMode ? "?preview=1" : "";
const previewKey = "club-resources:" + club + ":preview-v2";
const draftKey =
  "club-resources:" + club + (previewMode ? ":preview-draft-v2" : ":draft-v1");
type Draft = { data: ChartData; baseSha: string };

function exportData(data: ChartData) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${club}-org-structure.json`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const [data, setData] = useState<ChartData | null>(null);
  const [baseline, setBaseline] = useState("");
  const [sha, setSha] = useState("");
  const [session, setSession] = useState<EditorSession | null>(null);
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [savedDraft, setSavedDraft] = useState<Draft | null>(null);
  const [history, setHistory] = useState<ChartData[]>([]);
  const [future, setFuture] = useState<ChartData[]>([]);
  const [chartVersion, setChartVersion] = useState(0);
  const generation = useRef(0);
  const previewSource = useRef("");
  const dirty = Boolean(session && data && JSON.stringify(data) !== baseline);
  const validationError = data ? chartValidationError(data) : "";

  function acceptData(next: ChartData, nextSha: string) {
    setData(next);
    setBaseline(JSON.stringify(next));
    setSha(nextSha);
    setSelected(next.people.find((person) => !person.managerId)!.id);
    setHistory([]);
    setFuture([]);
    setChartVersion((current) => current + 1);
  }

  async function loadPublic() {
    const current = ++generation.current;
    setError("");
    setNotice("");
    let fallback = false;
    try {
      const response = await fetch(`${root}${chartPath(club)}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok)
        throw new Error("The published chart could not be loaded.");
      const next = readChart(await response.json());
      let displayed = next;
      if (previewMode) {
        previewSource.current = JSON.stringify(next);
        try {
          const saved = JSON.parse(localStorage.getItem(previewKey) || "null");
          if (
            typeof saved?.source === "string" &&
            JSON.stringify(readChart(JSON.parse(saved.source))) ===
              previewSource.current
          )
            displayed = readChart(saved.data);
        } catch {
          /* Invalid preview storage cannot replace the source chart. */
        }
      }
      if (generation.current !== current) return;
      acceptData(displayed, previewMode ? "local-preview" : "");
      fallback = true;
    } catch {
      /* The repository can still serve the current chart. */
    }
    if (previewMode) {
      if (!fallback)
        setError("The local preview could not be loaded. Try reloading.");
      return;
    }
    try {
      const snapshot = await loadSnapshot(club);
      if (generation.current !== current) return;
      acceptData(snapshot.data, snapshot.sha);
    } catch {
      if (generation.current !== current) return;
      if (!fallback)
        setError(
          "The chart could not be loaded. Check your connection and try again.",
        );
      else
        setNotice(
          "Published copy loaded. Live updates are temporarily unavailable.",
        );
    }
  }

  useEffect(() => {
    void loadPublic();
    return () => {
      generation.current++;
    };
  }, []);

  useEffect(() => {
    if (!session || !data) return;
    try {
      if (dirty)
        localStorage.setItem(draftKey, JSON.stringify({ data, baseSha: sha }));
      else if (!savedDraft) localStorage.removeItem(draftKey);
    } catch {
      setNotice(
        "Browser draft storage is unavailable. Export a backup before leaving.",
      );
    }
  }, [data, session, dirty, sha, savedDraft]);

  useEffect(() => {
    if (!dirty) return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);

  async function login(token: string) {
    setBusy(true);
    setError("");
    ++generation.current;
    try {
      if (previewMode && !data) throw new Error("Wait for the chart to load.");
      const connected = previewMode
        ? {
            session: { token: "", login: "Local preview" },
            snapshot: { data: data!, sha: "local-preview" },
          }
        : await connectEditor(club, token.trim());
      let draft: Draft | null = null;
      try {
        const raw = localStorage.getItem(draftKey);
        if (raw) {
          const parsed = JSON.parse(raw) as Draft;
          const recovered = readChart(parsed.data, true);
          if (typeof parsed.baseSha === "string")
            draft = { data: recovered, baseSha: parsed.baseSha };
        }
      } catch {
        /* An invalid saved draft cannot replace a validated tree. */
      }
      setSavedDraft(draft);
      acceptData(connected.snapshot.data, connected.snapshot.sha);
      setSession(connected.session);
      setLoginOpen(false);
      setNotice("");
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function change(next: ChartData) {
    if (!data || !session || busy) return;
    try {
      validateDraft(next);
    } catch (cause) {
      setError((cause as Error).message);
      return;
    }
    setHistory((current) => [...current.slice(-79), data]);
    setFuture([]);
    setData(next);
    setError("");
    setNotice("");
  }

  async function publish() {
    if (!session || !data || busy) return;
    setBusy(true);
    setError("");
    try {
      validateChart(data);
      const nextSha = previewMode
        ? "local-preview"
        : await publishChart(club, data, sha, session.token);
      if (previewMode)
        localStorage.setItem(
          previewKey,
          JSON.stringify({ source: previewSource.current, data }),
        );
      setSha(nextSha);
      setBaseline(JSON.stringify(data));
      setSavedDraft(null);
      setNotice(
        previewMode
          ? "Preview saved in this browser. Nothing was published."
          : "Saved to GitHub. The shared chart is updated; deployment of the hosted backup is pending.",
      );
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function reload() {
    if (
      dirty &&
      !window.confirm(
        "Discard the current draft and reload the published chart?",
      )
    )
      return;
    if (!session || previewMode) {
      setSavedDraft(null);
      void loadPublic();
      return;
    }
    setBusy(true);
    setError("");
    try {
      const snapshot = await loadSnapshot(club, session.token);
      setSavedDraft(null);
      acceptData(snapshot.data, snapshot.sha);
      setNotice("Latest published chart loaded.");
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function disconnect() {
    if (
      dirty &&
      !window.confirm(
        "Disconnect? Your unpublished draft will stay in this browser.",
      )
    )
      return;
    setSession(null);
    setSavedDraft(null);
    setHistory([]);
    setFuture([]);
    if (baseline) setData(JSON.parse(baseline));
    void loadPublic();
  }

  const selectedNode =
    data?.people.find((item) => item.id === selected) ??
    data?.subteams.find((item) => item.id === selected) ??
    data?.people[0];
  const editable = Boolean(session) && !embed;

  return (
    <main
      className={`app-shell ${embed ? "is-embed" : ""} ${editable ? "" : "is-public-view"}`}
    >
      {!embed && (
        <header className="topbar">
          <div className="brand-lockup">
            <div
              className={
                club === "webots"
                  ? "brand-mark brand-mark--webots"
                  : "brand-mark"
              }
            >
              <img
                src={club === "webots" ? weBotsLogo : chrcLogo}
                alt={label + " logo"}
              />
            </div>
            <div>
              <p className="eyebrow">Club Resources</p>
              <h1>{label} Organization</h1>
            </div>
          </div>
          <nav className="club-links" aria-label="Club resources">
            <a
              aria-current={club === "webots" ? "page" : undefined}
              href={root + "webots/org-structure/" + previewSuffix}
            >
              WE Bots
            </a>
            <a
              aria-current={club === "chrc" ? "page" : undefined}
              href={root + "chrc/org-structure/" + previewSuffix}
            >
              CHRC
            </a>
          </nav>
          <div className="topbar-actions">
            {editable ? (
              <>
                <button
                  className="primary-action"
                  disabled={busy || !dirty || Boolean(validationError)}
                  title={validationError || undefined}
                  onClick={publish}
                >
                  <Save size={16} />
                  {busy
                    ? "Working..."
                    : previewMode
                      ? "Save preview"
                      : "Publish"}
                </button>
                <button
                  className="icon-button"
                  aria-label="Disconnect editor"
                  title={`Disconnect ${session?.login}`}
                  disabled={busy}
                  onClick={disconnect}
                >
                  <LogOut size={17} />
                </button>
              </>
            ) : (
              <button
                className="edit-action"
                onClick={() => {
                  setError("");
                  if (previewMode) void login("");
                  else setLoginOpen(true);
                }}
              >
                <LockKeyhole size={16} />
                Edit chart
              </button>
            )}
          </div>
        </header>
      )}
      {previewMode && !embed && (
        <div className="preview-banner">
          <span className="preview-dot" />
          Local preview{" "}
          <span>Try the editor. Your changes stay in this browser.</span>
          <button
            disabled={busy}
            onClick={() => {
              if (
                dirty &&
                !window.confirm("Discard your preview changes and reset?")
              )
                return;
              localStorage.removeItem(previewKey);
              localStorage.removeItem(draftKey);
              setSession(null);
              setSavedDraft(null);
              void loadPublic();
            }}
          >
            Reset preview
          </button>
        </div>
      )}
      {(error || notice) && !loginOpen && (
        <div
          className={`status-banner ${error ? "is-error" : ""}`}
          role={error ? "alert" : "status"}
        >
          <span>{error || notice}</span>
          <button
            className="icon-button"
            title="Dismiss message"
            aria-label="Dismiss message"
            onClick={() => {
              setError("");
              setNotice("");
            }}
          >
            <X size={15} />
          </button>
        </div>
      )}
      {editable && validationError && (
        <div className="status-banner is-error" role="alert">
          Fix before publishing: {validationError}
        </div>
      )}
      {savedDraft && editable && (
        <div className="draft-banner">
          <span>
            {savedDraft.baseSha === sha
              ? "An unpublished draft is available."
              : "A saved draft is older than the published chart. Export it to recover your changes."}
          </span>
          <button
            className="edit-action"
            disabled={busy || savedDraft.baseSha !== sha}
            onClick={() => {
              change(savedDraft.data);
              setSavedDraft(null);
            }}
          >
            Restore draft
          </button>
          <button
            className="icon-button"
            title="Export saved draft"
            aria-label="Export saved draft"
            onClick={() => exportData(savedDraft.data)}
          >
            <Download size={16} />
          </button>
          <button
            className="icon-button"
            title="Discard saved draft"
            aria-label="Discard saved draft"
            disabled={busy}
            onClick={() => setSavedDraft(null)}
          >
            <Trash2 size={16} />
          </button>
        </div>
      )}
      {data ? (
        <>
          {!embed && (
            <div className="organization-summary">
              <span>
                <strong>{data.people.length}</strong> roles
              </span>
              <span>
                <strong>
                  {data.people.reduce(
                    (count, item) =>
                      count +
                      item.assignees.filter((p) => p.name.trim()).length,
                    0,
                  )}
                </strong>{" "}
                people
              </span>
              <span>
                <strong>
                  {data.people.filter((item) => item.hiring).length}
                </strong>{" "}
                hiring
              </span>
              <span>
                <strong>{data.subteams.length}</strong> subteams
              </span>
              {editable && (
                <span className="save-state">
                  {session?.login} ·{" "}
                  {dirty ? "Unpublished changes" : "Up to date"}
                </span>
              )}
            </div>
          )}
          <section className="workspace">
            <Chart
              key={`${club}-${chartVersion}`}
              data={data}
              editable={editable}
              selected={selected}
              onSelect={setSelected}
            />
            {editable && selectedNode && (
              <aside className="inspector" aria-label="Org chart editor">
                <div className="editor-actions">
                  <button
                    className="icon-button"
                    title="Undo"
                    aria-label="Undo"
                    disabled={!history.length || busy}
                    onClick={() => {
                      setFuture((current) => [...current, data]);
                      setData(history[history.length - 1]);
                      setHistory((current) => current.slice(0, -1));
                    }}
                  >
                    <Undo2 size={17} />
                  </button>
                  <button
                    className="icon-button"
                    title="Redo"
                    aria-label="Redo"
                    disabled={!future.length || busy}
                    onClick={() => {
                      setHistory((current) => [...current, data]);
                      setData(future[future.length - 1]);
                      setFuture((current) => current.slice(0, -1));
                    }}
                  >
                    <Redo2 size={17} />
                  </button>
                  <button
                    className="icon-button"
                    title="Export chart"
                    aria-label="Export chart"
                    onClick={() => exportData(data)}
                  >
                    <Download size={17} />
                  </button>
                  <button
                    className="icon-button"
                    title="Reload published chart"
                    aria-label="Reload published chart"
                    disabled={busy}
                    onClick={reload}
                  >
                    <RefreshCw size={17} />
                  </button>
                </div>
                <fieldset disabled={busy}>
                  <Editor
                    data={data}
                    key={selectedNode.id}
                    selected={selectedNode.id}
                    change={change}
                    select={setSelected}
                  />
                </fieldset>
              </aside>
            )}
          </section>
        </>
      ) : (
        <div className="loading-state">
          {error ? (
            <button className="edit-action" onClick={reload}>
              <RefreshCw size={16} />
              Retry loading chart
            </button>
          ) : (
            "Loading organization..."
          )}
        </div>
      )}
      {loginOpen && (
        <LoginDialog
          busy={busy}
          error={error}
          onConnect={login}
          onClose={() => {
            if (!busy) {
              setLoginOpen(false);
              setError("");
            }
          }}
        />
      )}
    </main>
  );
}

function LoginDialog({
  busy,
  error,
  onConnect,
  onClose,
}: {
  busy: boolean;
  error: string;
  onConnect: (token: string) => Promise<void>;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [token, setToken] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = token;
    setToken("");
    await onConnect(value);
  }
  return (
    <dialog
      ref={dialog}
      className="login-dialog"
      aria-labelledby="login-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="dialog-heading">
        <Github size={22} />
        <h2 id="login-title">Editor access</h2>
        <button
          className="icon-button"
          disabled={busy}
          title="Close"
          aria-label="Close"
          onClick={onClose}
        >
          <X size={17} />
        </button>
      </div>
      <p>
        Connect a GitHub account with write access to{" "}
        <strong>{REPOSITORY}</strong>.
      </p>
      <p>
        Create a fine-grained token for this repository with{" "}
        <strong>Contents: Read and write</strong>. Organization approval may be
        required. Your token stays in memory until you disconnect or close this
        page.
      </p>
      <a
        className="help-link"
        href={`https://github.com/settings/personal-access-tokens/new?name=Club%20Resources%20Editor&target_name=WEBotsUWO&contents=write`}
        target="_blank"
        rel="noopener noreferrer"
      >
        Create editor token <ExternalLink size={14} />
      </a>
      <form onSubmit={submit}>
        <label>
          <span>GitHub token</span>
          <input
            autoFocus
            type="password"
            autoComplete="off"
            spellCheck={false}
            required
            value={token}
            disabled={busy}
            onChange={(event) => setToken(event.target.value)}
          />
        </label>
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
        <button className="primary-action" disabled={busy || !token.trim()}>
          <LockKeyhole size={16} />
          {busy ? "Connecting..." : "Connect editor"}
        </button>
      </form>
      <a
        className="help-link"
        href={`https://github.com/${REPOSITORY}/blob/main/EDITING.md`}
        target="_blank"
        rel="noopener noreferrer"
      >
        Editing & permissions guide <ExternalLink size={14} />
      </a>
    </dialog>
  );
}
