import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

type Incident = {
  id: string;
  title: string;
  exception_type: string;
  status: string;
  level: string;
  occurrence_count: number;
  affected_user_count: number;
};

type Organization = {
  id: string;
  name: string;
  slug: string;
};

type Project = {
  id: string;
  name: string;
  slug: string;
  platform: string;
};

type ApiKeyResponse = {
  api_key: string;
  prefix: string;
};

function slugify(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function App() {
  const [token, setToken] = useState(localStorage.getItem("traceforge_token") || "");
  const [email, setEmail] = useState("demo@example.com");
  const [password, setPassword] = useState("password123");
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [organizationId, setOrganizationId] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectName, setProjectName] = useState("");
  const [projectId, setProjectId] = useState(localStorage.getItem("traceforge_project_id") || "");
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [apiKey, setApiKey] = useState("");
  const [message, setMessage] = useState("");
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showOrganizationForm, setShowOrganizationForm] = useState(false);
  const [showProjectForm, setShowProjectForm] = useState(false);

  async function api<T = unknown>(path: string, options: RequestInit = {}): Promise<T> {
    const headers = new Headers({ "Content-Type": "application/json" });
    if (token) headers.set("Authorization", `Bearer ${token}`);
    new Headers(options.headers).forEach((value, name) => headers.set(name, value));
    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers,
    });
    const body = response.status === 204 ? null : await response.json().catch(() => null);
    if (!response.ok) {
      const detail = body && typeof body === "object" && "detail" in body
        ? body.detail
        : undefined;
      throw new Error(typeof detail === "string" ? detail : `HTTP ${response.status}`);
    }
    return body as T;
  }

  async function loadWorkspace() {
    setWorkspaceLoading(true);
    setMessage("");
    try {
      const [organizationList, projectList] = await Promise.all([
        api<Organization[]>("/api/v1/organizations"),
        api<Project[]>("/api/v1/projects"),
      ]);
      setOrganizations(organizationList);
      setProjects(projectList);
      setOrganizationId(current =>
        organizationList.some(organization => organization.id === current)
          ? current
          : organizationList[0]?.id || ""
      );

      const savedProjectId = localStorage.getItem("traceforge_project_id") || "";
      const nextProjectId = projectList.some(project => project.id === savedProjectId)
        ? savedProjectId
        : projectList[0]?.id || "";
      setProjectId(nextProjectId);
      if (nextProjectId) {
        localStorage.setItem("traceforge_project_id", nextProjectId);
      } else {
        localStorage.removeItem("traceforge_project_id");
      }

      setShowOrganizationForm(organizationList.length === 0);
      setShowProjectForm(projectList.length === 0);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load your workspace.");
    } finally {
      setWorkspaceLoading(false);
    }
  }

  async function loadIncidents() {
    if (!token || !projectId) {
      setIncidents([]);
      return;
    }
    try {
      const body = await api<Incident[]>(`/api/v1/projects/${projectId}/incidents`);
      setIncidents(body);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to load incidents.");
    }
  }

  async function login() {
    try {
      setMessage("");
      const body = await api<{ access_token: string }>("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
        headers: {},
      });
      localStorage.setItem("traceforge_token", body.access_token);
      setToken(body.access_token);
      setMessage("Signed in.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Login failed.");
    }
  }

  async function register() {
    try {
      setMessage("");
      await api("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({ email, password }),
        headers: {},
      });
      await login();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Registration failed.");
    }
  }

  async function createOrganization(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = organizationName.trim();
    const slug = slugify(name);
    if (!slug) {
      setMessage("Enter an organization name using letters or numbers.");
      return;
    }

    setSaving(true);
    setMessage("");
    try {
      const organization = await api<Organization>("/api/v1/organizations", {
        method: "POST",
        body: JSON.stringify({ name, slug }),
      });
      setOrganizations(current => [...current, organization]);
      setOrganizationId(organization.id);
      setOrganizationName("");
      setShowOrganizationForm(false);
      setShowProjectForm(true);
      setMessage("Organization created. Now create a project.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not create organization.");
    } finally {
      setSaving(false);
    }
  }

  async function createProject(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = projectName.trim();
    const slug = slugify(name);
    if (!organizationId) {
      setMessage("Create or select an organization first.");
      return;
    }
    if (!slug) {
      setMessage("Enter a project name using letters or numbers.");
      return;
    }

    setSaving(true);
    setMessage("");
    try {
      const project = await api<Project>("/api/v1/projects", {
        method: "POST",
        body: JSON.stringify({
          organization_id: organizationId,
          name,
          slug,
          platform: "python",
        }),
      });
      setProjects(current => [...current, project]);
      setProjectId(project.id);
      localStorage.setItem("traceforge_project_id", project.id);
      setProjectName("");
      setShowProjectForm(false);
      setApiKey("");
      setMessage("Project created.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not create project.");
    } finally {
      setSaving(false);
    }
  }

  async function createApiKey() {
    if (!projectId) return;
    setSaving(true);
    setMessage("");
    try {
      const result = await api<ApiKeyResponse>("/api/v1/api-keys", {
        method: "POST",
        body: JSON.stringify({ project_id: projectId }),
      });
      setApiKey(result.api_key);
      setMessage("API key created. Copy it now; it is only shown once.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not create API key.");
    } finally {
      setSaving(false);
    }
  }

  async function copyApiKey() {
    try {
      await navigator.clipboard.writeText(apiKey);
      setMessage("API key copied.");
    } catch {
      setMessage("Copy failed. Select and copy the key manually.");
    }
  }

  function selectProject(id: string) {
    setProjectId(id);
    setApiKey("");
    if (id) {
      localStorage.setItem("traceforge_project_id", id);
    } else {
      localStorage.removeItem("traceforge_project_id");
    }
  }

  function signOut() {
    localStorage.removeItem("traceforge_token");
    localStorage.removeItem("traceforge_project_id");
    setToken("");
    setProjectId("");
    setProjects([]);
    setOrganizations([]);
    setIncidents([]);
    setApiKey("");
    setMessage("");
  }

  useEffect(() => {
    if (token) void loadWorkspace();
  }, [token]);

  useEffect(() => {
    void loadIncidents();
  }, [token, projectId]);

  const integrationExample = `from traceforge import TraceForge

client = TraceForge(
    api_key="${apiKey || "YOUR_API_KEY"}",
    endpoint="${API_URL}/api/v1/events",
)

try:
    raise RuntimeError("Example error")
except Exception as exc:
    client.capture_exception(exc)`;

  if (!token) {
    return (
      <main className="shell auth-shell">
        <section className="panel auth-card">
          <div className="eyebrow">TraceForge</div>
          <h1>Production incidents, without the noise.</h1>
          <p>Sign in to inspect grouped exceptions and affected users.</p>
          <label>Email<input value={email} onChange={event => setEmail(event.target.value)} /></label>
          <label>Password<input type="password" value={password} onChange={event => setPassword(event.target.value)} /></label>
          <div className="actions">
            <button onClick={login}>Sign in</button>
            <button className="secondary" onClick={register}>Create account</button>
          </div>
          {message && <p className="message">{message}</p>}
        </section>
      </main>
    );
  }

  return (
    <main className="shell">
      <header>
        <div>
          <div className="eyebrow">TraceForge</div>
          <h1>Incident Intelligence</h1>
        </div>
        <button className="secondary" onClick={signOut}>Sign out</button>
      </header>

      {workspaceLoading ? (
        <section className="panel empty">Loading your workspace...</section>
      ) : (
        <section className="panel workspace-panel">
          <div className="workspace-heading">
            <div>
              <h2>Workspace setup</h2>
              <p>Create or select a project to start tracking incidents.</p>
            </div>
            <div className="actions">
              {organizations.length > 0 && (
                <button className="secondary" onClick={() => setShowOrganizationForm(value => !value)}>
                  New organization
                </button>
              )}
              {organizations.length > 0 && (
                <button className="secondary" onClick={() => setShowProjectForm(value => !value)}>
                  New project
                </button>
              )}
            </div>
          </div>

          {projects.length > 0 && (
            <label>
              Project
              <select value={projectId} onChange={event => selectProject(event.target.value)}>
                {projects.map(project => (
                  <option value={project.id} key={project.id}>{project.name}</option>
                ))}
              </select>
            </label>
          )}

          {(organizations.length === 0 || showOrganizationForm) && (
            <form className="setup-form" onSubmit={createOrganization}>
              <h3>Create an organization</h3>
              <label>
                Organization name
                <input
                  required
                  value={organizationName}
                  onChange={event => setOrganizationName(event.target.value)}
                  placeholder="Acme"
                />
              </label>
              <button disabled={saving}>{saving ? "Creating..." : "Create organization"}</button>
            </form>
          )}

          {organizations.length > 0 && (projects.length === 0 || showProjectForm) && (
            <form className="setup-form" onSubmit={createProject}>
              <h3>Create a project</h3>
              <label>
                Organization
                <select value={organizationId} onChange={event => setOrganizationId(event.target.value)} required>
                  {organizations.map(organization => (
                    <option value={organization.id} key={organization.id}>{organization.name}</option>
                  ))}
                </select>
              </label>
              <label>
                Project name
                <input
                  required
                  value={projectName}
                  onChange={event => setProjectName(event.target.value)}
                  placeholder="Payments API"
                />
              </label>
              <button disabled={saving}>{saving ? "Creating..." : "Create project"}</button>
            </form>
          )}

          {projects.length === 0 && organizations.length > 0 && !showProjectForm && (
            <p className="helper-text">Create a project to continue.</p>
          )}
        </section>
      )}

      {projectId && (
        <section className="panel integration-panel">
          <div className="workspace-heading">
            <div>
              <h2>Connect your Python app</h2>
              <p>Create a project API key, then use the TraceForge SDK to send exceptions.</p>
            </div>
            <button onClick={createApiKey} disabled={saving}>
              {saving ? "Working..." : "Create API key"}
            </button>
          </div>
          {apiKey ? (
            <>
              <div className="key-row">
                <code>{apiKey}</code>
                <button className="secondary" onClick={copyApiKey}>Copy key</button>
              </div>
              <p className="helper-text">This key is shown once. Store it as a secret in your application.</p>
              <pre><code>{integrationExample}</code></pre>
              <p className="helper-text">The SDK source is in the repository’s <code>sdk-python</code> folder.</p>
            </>
          ) : (
            <p className="helper-text">Keys are only displayed when created. Generate a key to see the integration example.</p>
          )}
        </section>
      )}

      {projectId && (
        <>
          <section className="metrics">
            <div className="panel metric"><span>Open incidents</span><strong>{incidents.filter(incident => incident.status === "unresolved").length}</strong></div>
            <div className="panel metric"><span>Total occurrences</span><strong>{incidents.reduce((total, incident) => total + incident.occurrence_count, 0)}</strong></div>
            <div className="panel metric"><span>Affected users</span><strong>{incidents.reduce((total, incident) => total + incident.affected_user_count, 0)}</strong></div>
          </section>

          <section className="incident-list">
            {incidents.length === 0 ? (
              <div className="panel empty">No incidents yet for this project. Send an exception using the SDK to see it here.</div>
            ) : incidents.map(incident => (
              <article className="panel incident" key={incident.id}>
                <div className="row">
                  <span className={`severity ${incident.status}`}></span>
                  <strong>{incident.exception_type}</strong>
                  <span className="pill">{incident.status}</span>
                </div>
                <h2>{incident.title}</h2>
                <div className="row stats">
                  <span>{incident.occurrence_count} occurrences</span>
                  <span>{incident.affected_user_count} affected users</span>
                </div>
                {incident.status !== "resolved" && (
                  <button onClick={() => api(`/api/v1/incidents/${incident.id}`, {
                    method: "PATCH",
                    body: JSON.stringify({ status: "resolved" }),
                  }).then(loadIncidents).catch(error => {
                    setMessage(error instanceof Error ? error.message : "Could not resolve incident.");
                  })}>Resolve</button>
                )}
              </article>
            ))}
          </section>
        </>
      )}

      {message && <p className="message">{message}</p>}
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
