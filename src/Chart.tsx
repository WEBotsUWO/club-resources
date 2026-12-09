import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import {
  Copy,
  Mail,
  Maximize,
  MessageCircle,
  Minus,
  Plus,
  Search,
  Users,
  X,
  ArrowUpRight,
} from "lucide-react";
import {
  discordProfile,
  emailLink,
  type Assignee,
  type ChartData,
} from "./model";
import { layoutChart } from "./layout";

type Camera = { x: number; y: number; zoom: number };
const clamp = (zoom: number) => Math.max(0.15, Math.min(2.5, zoom));
export default function Chart({
  data,
  editable,
  selected,
  onSelect,
}: {
  data: ChartData;
  editable: boolean;
  selected: string;
  onSelect: (id: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [collapsed, setCollapsed] = useState(
    () =>
      new Set(
        data.people
          .filter(
            (r) => r.managerId && data.people.some((c) => c.managerId === r.id),
          )
          .map((r) => r.id),
      ),
  );
  const [viewport, setViewport] = useState({ width: 1000, height: 650 });
  const [camera, setCamera] = useState<Camera>({ x: 0, y: 0, zoom: 0.85 });
  const [dragging, setDragging] = useState(false);
  const viewportRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef(camera);
  const pointer = useRef<{
    id: number;
    x: number;
    y: number;
    camera: Camera;
    moved: boolean;
  } | null>(null);
  const byId = useMemo(
    () => new Map(data.people.map((p) => [p.id, p])),
    [data.people],
  );
  const query = search.trim().toLowerCase();

  useEffect(() => {
    if (!editable) return;
    setCategory("");
    setCollapsed((current) => {
      const next = new Set(current);
      const subteam = data.subteams.find((s) => s.id === selected);
      const parents = subteam
        ? subteam.parentIds
        : [byId.get(selected)?.managerId];
      for (let parent of parents) {
        while (parent) {
          next.delete(parent);
          parent = byId.get(parent)?.managerId;
        }
      }
      return next.size === current.size ? current : next;
    });
  }, [selected, editable, byId, data.subteams]);

  const visibleIds = useMemo(() => {
    const ids = new Set<string>();
    const ancestors = (id: string) => {
      let role = byId.get(id);
      while (role) {
        ids.add(role.id);
        role = role.managerId ? byId.get(role.managerId) : undefined;
      }
    };
    if (query || category) {
      for (const role of data.people) {
        if (
          (!category || role.teamId === category) &&
          (!query ||
            [
              role.role,
              role.description,
              ...role.assignees.flatMap((a) => [
                a.name,
                a.discordUsername,
                a.email,
              ]),
            ].some((v) => v.toLowerCase().includes(query)))
        )
          ancestors(role.id);
      }
      for (const subteam of data.subteams) {
        if (
          (!category || subteam.teamId === category) &&
          (!query || subteam.name.toLowerCase().includes(query))
        ) {
          ids.add(subteam.id);
          subteam.parentIds.forEach(ancestors);
        }
      }
    } else {
      for (const role of data.people) {
        let parent = role.managerId;
        let hidden = false;
        while (parent) {
          if (collapsed.has(parent)) {
            hidden = true;
            break;
          }
          parent = byId.get(parent)?.managerId;
        }
        if (!hidden) ids.add(role.id);
      }
      for (const subteam of data.subteams) {
        if (subteam.parentIds.some((p) => ids.has(p) && !collapsed.has(p)))
          ids.add(subteam.id);
      }
    }
    return ids;
  }, [data, byId, query, category, collapsed]);
  const layout = useMemo(
    () => layoutChart(data, visibleIds),
    [data, visibleIds],
  );
  const moveCamera = useCallback((next: Camera) => {
    cameraRef.current = next;
    setCamera(next);
  }, []);
  const fit = useCallback(
    (readable = false) => {
      const fitted = Math.min(
        1,
        (viewport.width - 48) / layout.width,
        (viewport.height - 42) / layout.height,
      );
      const zoom = readable
        ? viewport.width < 600
          ? Math.max(0.85, fitted)
          : layout.width <= 1600
            ? clamp(fitted)
            : Math.max(0.7, fitted)
        : clamp(fitted);
      const primary =
        layout.nodes.find(
          (n) => n.role && data.people.some((p) => p.managerId === n.id),
        ) ?? layout.nodes[0];
      const x =
        readable && zoom > fitted && primary
          ? viewport.width / 2 - (primary.x + primary.width / 2) * zoom
          : (viewport.width - layout.width * zoom) / 2;
      moveCamera({
        zoom,
        x,
        y: readable
          ? 18
          : Math.max(18, (viewport.height - layout.height * zoom) / 2),
      });
    },
    [viewport, layout, data.people, moveCamera],
  );
  useEffect(() => {
    const element = viewportRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setViewport({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      }),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  // Refit after layout changes, without moving the view on every text keystroke.
  const layoutKey = layout.nodes.map((n) => n.id + ":" + n.height).join(",");
  useEffect(() => {
    fit(true);
  }, [layoutKey, viewport.width, viewport.height, category, query]);
  useEffect(() => {
    if (!editable) return;
    const node = layout.nodes.find((n) => n.id === selected);
    if (!node) return;
    const current = cameraRef.current;
    let y = current.y;
    if (
      node.y * current.zoom + y < 12 ||
      (node.y + node.height) * current.zoom + y > viewport.height - 20
    )
      y = 24 - node.y * current.zoom;
    moveCamera({
      ...current,
      x: viewport.width / 2 - (node.x + node.width / 2) * current.zoom,
      y,
    });
  }, [selected, editable]);
  const zoomAt = useCallback(
    (factor: number, x: number, y: number) => {
      const current = cameraRef.current;
      const zoom = clamp(current.zoom * factor);
      moveCamera({
        zoom,
        x: x - ((x - current.x) * zoom) / current.zoom,
        y: y - ((y - current.y) * zoom) / current.zoom,
      });
    },
    [moveCamera],
  );
  useEffect(() => {
    const element = viewportRef.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => {
      const people = (event.target as Element).closest<HTMLElement>(
        ".role-assignees",
      );
      if (people && people.scrollHeight > people.clientHeight + 1) return;
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      zoomAt(
        Math.exp(-event.deltaY * 0.0015),
        event.clientX - rect.left,
        event.clientY - rect.top,
      );
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [zoomAt]);
  function startPan(event: PointerEvent<HTMLDivElement>) {
    if (
      event.button !== 0 ||
      (event.target as Element).closest("button, a, input, .role-assignees")
    )
      return;
    pointer.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      camera: cameraRef.current,
      moved: false,
    };
  }
  function pan(event: PointerEvent<HTMLDivElement>) {
    const state = pointer.current;
    if (!state || state.id !== event.pointerId) return;
    const dx = event.clientX - state.x,
      dy = event.clientY - state.y;
    if (Math.abs(dx) + Math.abs(dy) > 5) {
      state.moved = true;
      setDragging(true);
      event.currentTarget.setPointerCapture(event.pointerId);
      moveCamera({
        ...state.camera,
        x: state.camera.x + dx,
        y: state.camera.y + dy,
      });
    }
  }
  function endPan(event: PointerEvent<HTMLDivElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    setDragging(false);
    window.setTimeout(() => {
      pointer.current = null;
    }, 0);
  }
  function toggle(id: string) {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  const usedCategories = data.teams.filter((t) =>
    [...data.people, ...data.subteams].some((n) => n.teamId === t.id),
  );

  return (
    <section
      className="chart-stage"
      aria-label="Organizational structure graph"
    >
      <div className="chart-toolbar">
        <label className="search-control">
          <Search size={16} />
          <input
            aria-label="Search by name or role"
            placeholder="Find a person, role or team"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button aria-label="Clear search" onClick={() => setSearch("")}>
              <X size={14} />
            </button>
          )}
        </label>
        <div className="tree-actions">
          <button
            className="icon-button"
            aria-label="Expand all branches"
            title="Expand all"
            onClick={() => setCollapsed(new Set())}
          >
            <Plus size={16} />
          </button>
          <button
            className="icon-button"
            aria-label="Collapse branches"
            title="Collapse branches"
            onClick={() =>
              setCollapsed(
                new Set(
                  data.people.filter((r) => r.managerId).map((r) => r.id),
                ),
              )
            }
          >
            <Minus size={16} />
          </button>
        </div>
        <span className="toolbar-spacer" />
        <div className="zoom-control">
          <button
            aria-label="Zoom out"
            onClick={() =>
              zoomAt(1 / 1.2, viewport.width / 2, viewport.height / 2)
            }
          >
            <Minus size={15} />
          </button>
          <span>{Math.round(camera.zoom * 100)}%</span>
          <button
            aria-label="Zoom in"
            onClick={() => zoomAt(1.2, viewport.width / 2, viewport.height / 2)}
          >
            <Plus size={15} />
          </button>
        </div>
        <button
          className="fit-button"
          aria-label="Fit chart"
          onClick={() => fit()}
        >
          <Maximize size={14} />
          <span>Fit all</span>
        </button>
      </div>
      <div className="category-strip" aria-label="Filter categories">
        <button
          className={!category ? "is-active" : ""}
          onClick={() => setCategory("")}
        >
          All categories
        </button>
        {usedCategories.map((t) => (
          <button
            key={t.id}
            className={category === t.id ? "is-active" : ""}
            aria-pressed={category === t.id}
            onClick={() => setCategory(category === t.id ? "" : t.id)}
          >
            <i style={{ background: t.color }} />
            {t.name}
          </button>
        ))}
      </div>
      <div
        className={"chart-scroll " + (dragging ? "is-panning" : "")}
        ref={viewportRef}
        onPointerDown={startPan}
        onPointerMove={pan}
        onPointerUp={endPan}
        onPointerCancel={endPan}
      >
        {!visibleIds.size && (
          <div className="empty-state" role="status">
            No matching people, roles or teams.
          </div>
        )}
        <svg
          className="org-svg"
          width="100%"
          height="100%"
          aria-label="Org chart"
        >
          <g
            transform={
              "translate(" +
              camera.x +
              "," +
              camera.y +
              ") scale(" +
              camera.zoom +
              ")"
            }
          >
            {layout.links.map(({ source, target }) => {
              const x1 = source.x + source.width / 2,
                y1 = source.y + source.height,
                x2 = target.x + target.width / 2,
                y2 = target.y;
              return (
                <path
                  key={source.id + ":" + target.id}
                  data-source={source.id}
                  data-target={target.id}
                  className={
                    "org-link " + (target.subteam ? "is-members-link" : "")
                  }
                  d={
                    "M " +
                    x1 +
                    " " +
                    y1 +
                    " C " +
                    x1 +
                    " " +
                    (y1 + 35) +
                    ", " +
                    x2 +
                    " " +
                    (y2 - 35) +
                    ", " +
                    x2 +
                    " " +
                    y2
                  }
                />
              );
            })}
            {layout.nodes.map((node) => {
              const item = node.role ?? node.subteam!;
              const team = data.teams.find((t) => t.id === item.teamId)!;
              const style = { "--team-color": team.color } as CSSProperties;
              if (node.subteam)
                return (
                  <foreignObject
                    key={node.id}
                    x={node.x}
                    y={node.y}
                    width={node.width}
                    height={node.height}
                  >
                    <article
                      className={
                        "subteam-bubble " +
                        (editable && selected === node.id ? "is-selected" : "")
                      }
                      style={style}
                      data-subteam-id={node.id}
                    >
                      <Users size={17} />
                      <span title={node.subteam.name}>{node.subteam.name}</span>
                      {editable && (
                        <button
                          className="card-select"
                          aria-label={"Edit subteam " + node.subteam.name}
                          onClick={() => onSelect(node.id)}
                        />
                      )}
                    </article>
                  </foreignObject>
                );
              const role = node.role!;
              const reports =
                data.people.filter((r) => r.managerId === role.id).length +
                data.subteams.filter((s) => s.parentIds.includes(role.id))
                  .length;
              return (
                <foreignObject
                  key={node.id}
                  x={node.x}
                  y={node.y}
                  width={node.width}
                  height={node.height}
                >
                  <article
                    className={[
                      "person-card",
                      editable && selected === role.id ? "is-selected" : "",
                      role.hiring ? "is-hiring" : "",
                    ].join(" ")}
                    style={style}
                    data-role-id={role.id}
                  >
                    {editable && (
                      <button
                        className="card-select"
                        aria-label={"Edit " + role.role}
                        onClick={() => {
                          if (!pointer.current?.moved) onSelect(role.id);
                        }}
                      />
                    )}
                    <div className="card-badge-row">
                      <span className="team-pill" title={team.name}>
                        <i />
                        {team.name}
                      </span>
                      {role.hiring && (
                        <span className="hiring-badge">
                          <span />
                          Hiring
                        </span>
                      )}
                    </div>
                    <h3
                      className="role-title"
                      title={
                        role.role +
                        (role.description ? " — " + role.description : "")
                      }
                    >
                      {role.role}
                    </h3>
                    <div
                      className="role-assignees"
                      onClick={(event) => {
                        if (
                          editable &&
                          !(event.target as Element).closest("a,button")
                        )
                          onSelect(role.id);
                      }}
                      onKeyDown={(event) => {
                        if (event.target !== event.currentTarget) return;
                        if (event.key === "End" || event.key === "Home") {
                          event.preventDefault();
                          event.currentTarget.scrollTop =
                            event.key === "End"
                              ? event.currentTarget.scrollHeight
                              : 0;
                        }
                      }}
                      tabIndex={role.assignees.length ? 0 : undefined}
                      aria-label={"People assigned to " + role.role}
                    >
                      {role.assignees.length ? (
                        role.assignees.map((person) => (
                          <div
                            key={person.id}
                            className="assignee"
                            data-person-id={person.id}
                          >
                            <span className="assignee-name" title={person.name}>
                              {person.name || "Add a name"}
                            </span>
                            <ContactIcons person={person} />
                          </div>
                        ))
                      ) : (
                        <div
                          className={
                            "vacant-name " + (role.hiring ? "is-open" : "")
                          }
                        >
                          {role.hiring ? "Open position" : "Unassigned"}
                          {role.hiring && <ArrowUpRight size={18} />}
                        </div>
                      )}
                    </div>
                    <div className="person-meta">
                      {role.assignees.length > 2 && (
                        <span className="people-count">
                          {role.assignees.length} people · scroll
                        </span>
                      )}
                      {reports > 0 && !query && !category && (
                        <button
                          className="expand-toggle"
                          aria-label={
                            (collapsed.has(role.id) ? "Expand " : "Collapse ") +
                            role.role +
                            " branch"
                          }
                          onClick={() => toggle(role.id)}
                        >
                          {reports}{" "}
                          {collapsed.has(role.id) ? (
                            <Plus size={12} />
                          ) : (
                            <Minus size={12} />
                          )}
                        </button>
                      )}
                    </div>
                  </article>
                </foreignObject>
              );
            })}
          </g>
        </svg>
        <div className="canvas-hint">
          Drag to explore <span>·</span> Scroll to zoom
        </div>
      </div>
    </section>
  );
}
function ContactIcons({ person }: { person: Assignee }) {
  const [copyStatus, setCopyStatus] = useState("");
  const discord = discordProfile(person.discordId),
    email = emailLink(person.email);
  async function copyUsername() {
    try {
      await navigator.clipboard.writeText(person.discordUsername);
      setCopyStatus("Username copied");
    } catch {
      setCopyStatus(person.discordUsername);
    }
    window.setTimeout(() => setCopyStatus(""), 3000);
  }
  return (
    <div className="contact-icons">
      {discord ? (
        <a
          href={discord}
          target="_blank"
          rel="noopener noreferrer"
          title={person.discordUsername || "Discord profile"}
          aria-label={"Discord profile for " + person.name}
        >
          <MessageCircle size={14} />
        </a>
      ) : person.discordUsername ? (
        <button
          onClick={copyUsername}
          title={person.discordUsername}
          aria-label={"Copy Discord username for " + person.name}
        >
          <Copy size={13} />
        </button>
      ) : null}
      {email && (
        <a
          href={email}
          title={person.email}
          aria-label={"Email " + person.name}
        >
          <Mail size={14} />
        </a>
      )}
      {copyStatus && (
        <span className="copy-status" role="status">
          {copyStatus}
        </span>
      )}
    </div>
  );
}
