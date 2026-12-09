import { useState } from "react";
import {
  Briefcase,
  Plus,
  Trash2,
  Users,
  Layers,
  ArrowRight,
} from "lucide-react";
import {
  MAX_ASSIGNEES,
  MAX_ROLES,
  MAX_SUBTEAMS,
  descendants,
  removeCategory,
  removeRole,
  type Assignee,
  type ChartData,
  type Person,
  type Subteam,
} from "./model";

export default function Editor({
  data,
  selected,
  change,
  select,
}: {
  data: ChartData;
  selected: string;
  change: (data: ChartData) => void;
  select: (id: string) => void;
}) {
  const role = data.people.find((r) => r.id === selected);
  const subteam = data.subteams.find((s) => s.id === selected);
  const [error, setError] = useState("");
  const [removingCategory, setRemovingCategory] = useState("");
  const [replacement, setReplacement] = useState("");
  const updateRole = (patch: Partial<Person>) =>
    change({
      ...data,
      people: data.people.map((r) =>
        r.id === selected ? { ...r, ...patch } : r,
      ),
    });
  const updateSubteam = (patch: Partial<Subteam>) =>
    change({
      ...data,
      subteams: data.subteams.map((s) =>
        s.id === selected ? { ...s, ...patch } : s,
      ),
    });
  function assignPerson(id: string, patch: Partial<Assignee>) {
    if (role)
      updateRole({
        assignees: role.assignees.map((p) =>
          p.id === id ? { ...p, ...patch } : p,
        ),
      });
  }
  function addRole(parent?: Person) {
    if (data.people.length >= MAX_ROLES) return;
    const id = crypto.randomUUID();
    const next: Person = {
      id,
      role: "New role",
      description: "",
      assignees: [],
      teamId: parent?.teamId ?? data.teams[0].id,
      ...(parent ? { managerId: parent.id } : {}),
      hiring: false,
    };
    change({ ...data, people: [...data.people, next] });
    select(id);
  }
  function addSubteam() {
    if (!role || data.subteams.length >= MAX_SUBTEAMS) return;
    const id = crypto.randomUUID();
    change({
      ...data,
      subteams: [
        ...data.subteams,
        { id, name: "New subteam", teamId: role.teamId, parentIds: [role.id] },
      ],
    });
    select(id);
  }
  const childIds = role ? descendants(data.people, role.id) : new Set<string>();
  const possibleManagers = role
    ? data.people.filter((r) => r.id !== role.id && !childIds.has(r.id))
    : [];

  return (
    <>
      <div className="inspector-heading">
        <span className="eyebrow">Chart editor</span>
        <span className="editing-pill">{subteam ? "Subteam" : "Role"}</span>
      </div>
      <label>
        <span>Jump to</span>
        <select
          aria-label="Select role or subteam"
          value={selected}
          onChange={(e) => {
            select(e.target.value);
            setError("");
          }}
        >
          <optgroup label="Roles">
            {data.people.map((r) => (
              <option key={r.id} value={r.id}>
                {(r.role || "Untitled role") +
                  " · " +
                  data.teams.find((t) => t.id === r.teamId)?.name}
              </option>
            ))}
          </optgroup>
          <optgroup label="Subteams">
            {data.subteams.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name || "Untitled subteam"}
              </option>
            ))}
          </optgroup>
        </select>
      </label>
      {error && (
        <p className="inline-error" role="alert">
          {error}
        </p>
      )}
      {role && (
        <>
          <section className="inspector-section">
            <div className="section-heading">
              <Briefcase size={15} />
              <h2>Role details</h2>
            </div>
            <label>
              <span>Role title</span>
              <input
                maxLength={100}
                value={role.role}
                onChange={(e) => updateRole({ role: e.target.value })}
              />
            </label>
            <label>
              <span>Category</span>
              <select
                aria-label="Category"
                value={role.teamId}
                onChange={(e) => updateRole({ teamId: e.target.value })}
              >
                {data.teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span>Reports to</span>
              <select
                aria-label="Reports to"
                value={role.managerId || ""}
                onChange={(e) =>
                  updateRole({ managerId: e.target.value || undefined })
                }
              >
                <option value="">Top-level role</option>
                {possibleManagers.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.role +
                      " · " +
                      data.teams.find((t) => t.id === r.teamId)?.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>
                Responsibilities <small>shown on hover</small>
              </span>
              <textarea
                maxLength={240}
                rows={2}
                value={role.description}
                onChange={(e) => updateRole({ description: e.target.value })}
              />
            </label>
            <label
              className={
                "switch-row hiring-switch " + (role.hiring ? "is-active" : "")
              }
            >
              <input
                type="checkbox"
                checked={role.hiring}
                onChange={(e) => updateRole({ hiring: e.target.checked })}
              />
              <span>
                <strong>Hiring for this role</strong>
                <small>Show a visible hiring badge on the chart</small>
              </span>
            </label>
          </section>
          <section className="inspector-section">
            <div className="section-heading">
              <Users size={15} />
              <h2>People</h2>
              <span className="section-count">{role.assignees.length}</span>
            </div>
            {!role.assignees.length && (
              <p className="field-help">
                Nobody assigned yet. Add as many people as this role needs.
              </p>
            )}
            {role.assignees.map((person, i) => (
              <fieldset
                className="assignee-editor"
                key={person.id}
                aria-label={"Person " + (i + 1)}
              >
                <div className="person-editor-heading">
                  <span>Person {i + 1}</span>
                  <button
                    className="icon-button danger-icon"
                    aria-label={"Remove person " + (i + 1)}
                    onClick={() =>
                      updateRole({
                        assignees: role.assignees.filter(
                          (p) => p.id !== person.id,
                        ),
                      })
                    }
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
                <label>
                  <span>Person's name</span>
                  <input
                    maxLength={80}
                    value={person.name}
                    placeholder="Full name"
                    onChange={(e) =>
                      assignPerson(person.id, { name: e.target.value })
                    }
                  />
                </label>
                <label>
                  <span>Email</span>
                  <input
                    type="email"
                    maxLength={254}
                    value={person.email}
                    placeholder="name@example.com"
                    onChange={(e) =>
                      assignPerson(person.id, { email: e.target.value.trim() })
                    }
                  />
                </label>
                <label>
                  <span>Discord username</span>
                  <input
                    maxLength={80}
                    value={person.discordUsername}
                    placeholder="username"
                    onChange={(e) =>
                      assignPerson(person.id, {
                        discordUsername: e.target.value,
                      })
                    }
                  />
                </label>
                <label>
                  <span>
                    Discord user ID <small>optional profile link</small>
                  </span>
                  <input
                    inputMode="numeric"
                    maxLength={20}
                    value={person.discordId}
                    onChange={(e) =>
                      assignPerson(person.id, {
                        discordId: e.target.value.trim(),
                      })
                    }
                  />
                </label>
              </fieldset>
            ))}
            <button
              className="secondary-action wide-button"
              disabled={role.assignees.length >= MAX_ASSIGNEES}
              onClick={() =>
                updateRole({
                  assignees: [
                    ...role.assignees,
                    {
                      id: crypto.randomUUID(),
                      name: "",
                      email: "",
                      discordUsername: "",
                      discordId: "",
                    },
                  ],
                })
              }
            >
              <Plus size={15} />
              Add person
            </button>
          </section>
          <section className="inspector-section">
            <div className="section-heading">
              <Layers size={15} />
              <h2>Reporting</h2>
            </div>
            <div className="button-row">
              <button
                className="secondary-action"
                disabled={data.people.length >= MAX_ROLES}
                onClick={() => addRole(role)}
              >
                <Plus size={14} />
                Add report
              </button>
              <button
                className="secondary-action"
                disabled={data.subteams.length >= MAX_SUBTEAMS}
                onClick={addSubteam}
              >
                <Users size={14} />
                Add subteam
              </button>
            </div>
            <p className="field-help">
              A subteam is a small name-only bubble. Connect it to multiple
              roles to show a shared team.
            </p>
            <button
              className="danger-action"
              onClick={() => {
                try {
                  const next = removeRole(data, role.id);
                  change(next);
                  select(role.managerId ?? next.people[0].id);
                  setError("");
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              <Trash2 size={14} />
              Remove role
            </button>
          </section>
        </>
      )}
      {subteam && (
        <section className="inspector-section">
          <div className="section-heading">
            <Users size={15} />
            <h2>Subteam</h2>
          </div>
          <p className="field-help">
            Just a team name. No positions, people or contact details are
            assigned to this bubble.
          </p>
          <label>
            <span>Subteam name</span>
            <input
              maxLength={80}
              value={subteam.name}
              onChange={(e) => updateSubteam({ name: e.target.value })}
            />
          </label>
          <label>
            <span>Category</span>
            <select
              aria-label="Category"
              value={subteam.teamId}
              onChange={(e) => updateSubteam({ teamId: e.target.value })}
            >
              {data.teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <fieldset className="parent-options">
            <legend>Led by</legend>
            <p className="field-help">
              Choose one or more roles. Each gets a connection to this same
              bubble.
            </p>
            {data.people.map((r) => (
              <label className="switch-row" key={r.id}>
                <input
                  type="checkbox"
                  data-parent-id={r.id}
                  checked={subteam.parentIds.includes(r.id)}
                  disabled={
                    subteam.parentIds.length === 1 &&
                    subteam.parentIds.includes(r.id)
                  }
                  onChange={(e) =>
                    updateSubteam({
                      parentIds: e.target.checked
                        ? [...subteam.parentIds, r.id]
                        : subteam.parentIds.filter((id) => id !== r.id),
                    })
                  }
                />
                <span>
                  {r.role}
                  <small style={{ display: "block", margin: "2px 0 0" }}>
                    {data.teams.find((t) => t.id === r.teamId)?.name}
                  </small>
                </span>
              </label>
            ))}
          </fieldset>
          <button
            className="danger-action"
            onClick={() => {
              change({
                ...data,
                subteams: data.subteams.filter((s) => s.id !== subteam.id),
              });
              select(data.people[0].id);
            }}
          >
            <Trash2 size={14} />
            Remove subteam
          </button>
        </section>
      )}
      <section className="inspector-section">
        <div className="section-heading">
          <Layers size={15} />
          <h2>Categories</h2>
          <span className="section-count">{data.teams.length}</span>
        </div>
        <p className="field-help">
          Categories give roles and subteams their colors.
        </p>
        <div className="team-list">
          {data.teams.map((team) => (
            <div
              className="category-editor"
              key={team.id}
              role="group"
              aria-label={"Category " + team.name}
            >
              <div className="team-row">
                <input
                  className="color-input"
                  type="color"
                  aria-label={team.name + " color"}
                  value={team.color}
                  onChange={(e) =>
                    change({
                      ...data,
                      teams: data.teams.map((t) =>
                        t.id === team.id ? { ...t, color: e.target.value } : t,
                      ),
                    })
                  }
                />
                <input
                  className="team-name-input"
                  maxLength={60}
                  aria-label={team.name + " name"}
                  value={team.name}
                  onChange={(e) =>
                    change({
                      ...data,
                      teams: data.teams.map((t) =>
                        t.id === team.id ? { ...t, name: e.target.value } : t,
                      ),
                    })
                  }
                />
                <button
                  className="icon-button danger-icon"
                  aria-label={"Remove category " + team.name}
                  disabled={data.teams.length === 1}
                  title={
                    data.teams.length === 1
                      ? "Keep at least one category"
                      : "Remove category"
                  }
                  onClick={() => {
                    setRemovingCategory(team.id);
                    setReplacement("");
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
              {removingCategory === team.id && (
                <div className="category-removal">
                  {[...data.people, ...data.subteams].some(
                    (n) => n.teamId === team.id,
                  ) ? (
                    <label>
                      <span>Move its roles and subteams to</span>
                      <select
                        aria-label="Replacement category"
                        value={replacement}
                        onChange={(e) => setReplacement(e.target.value)}
                      >
                        <option value="">Choose a category</option>
                        {data.teams
                          .filter((t) => t.id !== team.id)
                          .map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                      </select>
                    </label>
                  ) : (
                    <p className="field-help">
                      This category is unused and can be removed.
                    </p>
                  )}
                  <div className="button-row">
                    <button
                      className="danger-action"
                      disabled={
                        !replacement &&
                        [...data.people, ...data.subteams].some(
                          (n) => n.teamId === team.id,
                        )
                      }
                      onClick={() => {
                        try {
                          change(removeCategory(data, team.id, replacement));
                          setRemovingCategory("");
                          setError("");
                        } catch (e) {
                          setError((e as Error).message);
                        }
                      }}
                    >
                      Remove category
                    </button>
                    <button
                      className="text-button"
                      onClick={() => setRemovingCategory("")}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
        <button
          className="secondary-action wide-button"
          onClick={() =>
            change({
              ...data,
              teams: [
                ...data.teams,
                {
                  id: crypto.randomUUID(),
                  name: "New category",
                  color: "#8ea6c8",
                },
              ],
            })
          }
        >
          <Plus size={14} />
          Add category
        </button>
      </section>
      <button
        className="text-button add-top-role"
        disabled={data.people.length >= MAX_ROLES}
        onClick={() => addRole()}
      >
        Add a top-level role <ArrowRight size={14} />
      </button>
    </>
  );
}
