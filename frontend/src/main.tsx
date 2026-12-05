import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import WelcomePage from "./WelcomePage";
import "./styles.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

type Incident = {
  id: string;
  title: string;
  latest_event_message: string | null;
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

type AiStatus = {
  available: boolean;
  model: string;
};

type IncidentAnalysis = {
  summary: string;
  likely_causes: string[];
  recommended_actions: string[];
  confidence: "low" | "medium" | "high";
};

type IncidentAnalysisResponse = {
  model: string;
  analysis: IncidentAnalysis;
};

type StackFrame = {
  file: string;
  function: string;
  line: number;
};

type IncidentEvent = {
  event_id: string;
  environment: string;
  level: string;
  message: string;
  stack_trace: StackFrame[];
  received_at: string;
};

function slugify(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function App() {
  const [token, setToken] = useState(localStorage.getItem("traceforge_token") || "");
  const [authView, setAuthView] = useState<"login" | "register" | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);
  const [aiStatusError, setAiStatusError] = useState("");
  const [aiConsent, setAiConsent] = useState(false);
  const [analysisByIncident, setAnalysisByIncident] = useState<Record<string, IncidentAnalysisResponse>>({});
  const [analyzingIncidentId, setAnalyzingIncidentId] = useState("");
  const [expandedIncidentId, setExpandedIncidentId] = useState("");
  const [incidentDetail, setIncidentDetail] = useState<{ incidentId: string; event: IncidentEvent } | null>(null);
  const [detailLoadingId, setDetailLoadingId] = useState("");
  const [detailError, setDetailError] = useState<{ incidentId: string; message: string } | null>(null);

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
      try {
        setAiStatus(await api<AiStatus>("/api/v1/ai/status"));
        setAiStatusError("");
      } catch (error) {
        setAiStatus(null);
        setAiStatusError(error instanceof Error ? error.message : "Could not check AI triage availability.");
      }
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
      setAuthView(null);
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
    setAiStatus(null);
    setAnalysisByIncident({});
    setAiConsent(false);
    setAuthView(null);
    setMessage("");
  }

  async function sendSampleEvent() {
    if (!apiKey) return;
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch(`${API_URL}/api/v1/events`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `TraceForge ${apiKey}`,
        },
        body: JSON.stringify({
          event_id: crypto.randomUUID(),
          environment: "development",
          level: "error",
          exception: {
            type: "RuntimeError",
            message: "Sample payment request failed",
          },
          stack_trace: [{
            file: "sample_app.py",
            function: "process_payment",
            line: 42,
          }],
          user_id: "sample-user",
          release: "1.0.0",
        }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        const detail = body && typeof body === "object" && "detail" in body
          ? body.detail
          : undefined;
        throw new Error(typeof detail === "string" ? detail : `HTTP ${response.status}`);
      }
      setMessage("Sample event accepted. It may take a few seconds to appear if your worker is enabled.");
      window.setTimeout(() => void loadIncidents(), 1000);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not send the sample event.");
    } finally {
      setSaving(false);
    }
  }

  async function analyzeIncident(incidentId: string) {
    if (!aiConsent) {
      setMessage("Confirm the AI data-sharing notice before requesting an analysis.");
      return;
    }
    setAnalyzingIncidentId(incidentId);
    setMessage("");
    try {
      const result = await api<IncidentAnalysisResponse>(`/api/v1/incidents/${incidentId}/analysis`, {
        method: "POST",
        body: JSON.stringify({ confirm_external_processing: true }),
      });
      setAnalysisByIncident(current => ({ ...current, [incidentId]: result }));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "AI analysis failed.");
    } finally {
      setAnalyzingIncidentId("");
    }
  }

  async function toggleIncidentDetails(incidentId: string) {
    if (expandedIncidentId === incidentId) {
      setExpandedIncidentId("");
      return;
    }

    setExpandedIncidentId(incidentId);
    setIncidentDetail(null);
    setDetailError(null);
    setDetailLoadingId(incidentId);
    try {
      const event = await api<IncidentEvent>(
        `/api/v1/incidents/${incidentId}/events/latest`
      );
      setIncidentDetail({ incidentId, event });
    } catch (error) {
      setDetailError({
        incidentId,
        message: error instanceof Error ? error.message : "Could not load the error details.",
      });
    } finally {
      setDetailLoadingId(current => current === incidentId ? "" : current);
    }
  }

  useEffect(() => {
    if (token) void loadWorkspace();
  }, [token]);

  useEffect(() => {
    void loadIncidents();
  }, [token, projectId]);

  const integrationExample = `import os
from traceforge import TraceForge

client = TraceForge(
    api_key=os.environ["TRACEFORGE_API_KEY"],
    endpoint=os.environ.get(
        "TRACEFORGE_ENDPOINT",
        "${API_URL}/api/v1/events",
    ),
)

try:
    raise RuntimeError("Sample payment request failed")
except Exception as exc:
    client.capture_exception(exc, user_id="sample-user", release="1.0.0")`;

  if (!token) {
    if (!authView) {
      return (
        <WelcomePage
          onSignIn={() => { setMessage(""); setAuthView("login"); }}
          onCreateAccount={() => { setMessage(""); setAuthView("register"); }}
        />
      );
    }

    return (
      <main className="shell auth-shell">
        <section className="panel auth-card">
          <button className="text-back" onClick={() => { setAuthView(null); setMessage(""); }}>← Back to product guide</button>
          <div className="eyebrow">TraceForge workspace</div>
          <h1>{authView === "register" ? "Create your account" : "Welcome back"}</h1>
          <p>{authView === "register" ? "Create an account to set up an organization and project." : "Sign in to manage projects and inspect grouped incidents."}</p>
          <label>Email<input required type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" /></label>
          <label>Password<input required minLength={authView === "register" ? 8 : undefined} type="password" autoComplete={authView === "register" ? "new-password" : "current-password"} value={password} onChange={event => setPassword(event.target.value)} placeholder={authView === "register" ? "At least 8 characters" : "Your password"} /></label>
          <div className="actions">
            <button onClick={authView === "register" ? register : login}>
              {authView === "register" ? "Create account" : "Sign in"}
            </button>
            <button className="secondary" onClick={() => {
              setMessage("");
              setAuthView(authView === "register" ? "login" : "register");
            }}>
              {authView === "register" ? "I already have an account" : "Create account"}
            </button>
          </div>
          {message && <p className="message">{message}</p>}
        </section>
      </main>
    );
  }

  if (showGuide) {
    return (
      <WelcomePage
        onSignIn={() => setShowGuide(false)}
        onCreateAccount={() => setShowGuide(false)}
        onReturnToDashboard={() => setShowGuide(false)}
      />
    );
  }

  return (
    <main className="shell">
      <header>
        <div>
          <div className="eyebrow">TraceForge</div>
          <h1>Incident Intelligence</h1>
        </div>
        <div className="header-actions">
          <button className="secondary" onClick={() => setShowGuide(true)}>Product &amp; integration guide</button>
          <button className="secondary" onClick={signOut}>Sign out</button>
        </div>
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
              <pre><code>{`pip install "git+https://github.com/jishnusathyan0418/traceforge_@main#subdirectory=sdk-python"`}</code></pre>
              <pre><code>{integrationExample}</code></pre>
              <div className="dashboard-env">
                <p><code>TRACEFORGE_API_KEY</code> = the key copied above</p>
                <p><code>TRACEFORGE_ENDPOINT</code> = <code>{API_URL}/api/v1/events</code></p>
              </div>
              <button className="secondary sample-event-button" onClick={sendSampleEvent} disabled={saving}>
                {saving ? "Sending..." : "Send a safe sample error"}
              </button>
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

          <section className="panel ai-consent-panel">
            <div className="ai-consent-copy">
              <span className="eyebrow"><span className="sparkle">✳</span> Optional AI triage</span>
              <h2>Ask for a debugging lead</h2>
              <p>
                Sends a redacted exception message and up to 8 stack frames to Google Gemini only
                when you click Analyze. User IDs, release metadata, and event context are excluded.
                Redaction is best-effort.
              </p>
              {aiStatusError ? (
                <p className="helper-text">Could not check AI availability: {aiStatusError}</p>
              ) : aiStatus?.available ? (
                <p className="ai-ready">Ready · {aiStatus.model}</p>
              ) : (
                <p className="helper-text">Not configured. Add <code>GEMINI_API_KEY</code> to the TraceForge API service environment to enable it.</p>
              )}
            </div>
            {aiStatus?.available && (
              <label className="consent-label">
                <input
                  type="checkbox"
                  checked={aiConsent}
                  onChange={event => setAiConsent(event.target.checked)}
                />
                I understand Google’s free-tier prompts may be used to improve its products, and I consent to sending this redacted incident for this analysis.
              </label>
            )}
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
                {incident.latest_event_message && (
                  <p className="incident-message-preview">
                    <span>Latest error description</span>
                    <strong>{incident.latest_event_message}</strong>
                  </p>
                )}
                <div className="row stats">
                  <span>{incident.occurrence_count} occurrences</span>
                  <span>{incident.affected_user_count} affected users</span>
                </div>
                <div className="incident-actions">
                  <button className="secondary" onClick={() => void toggleIncidentDetails(incident.id)}>
                    {expandedIncidentId === incident.id ? "Hide error details" : "View error details"}
                  </button>
                  <button
                    className="secondary"
                    disabled={!aiStatus?.available || !aiConsent || analyzingIncidentId === incident.id}
                    onClick={() => void analyzeIncident(incident.id)}
                  >
                    {analyzingIncidentId === incident.id ? "Analyzing..." : "✳ Analyze with AI"}
                  </button>
                {incident.status !== "resolved" && (
                  <button onClick={() => api(`/api/v1/incidents/${incident.id}`, {
                    method: "PATCH",
                    body: JSON.stringify({ status: "resolved" }),
                  }).then(loadIncidents).catch(error => {
                    setMessage(error instanceof Error ? error.message : "Could not resolve incident.");
                  })}>Resolve</button>
                )}
                </div>
                {expandedIncidentId === incident.id && (
                  <section className="incident-detail" aria-label="Error details">
                    {detailLoadingId === incident.id && <p>Loading latest event...</p>}
                    {detailError?.incidentId === incident.id && (
                      <p className="detail-error">{detailError.message}</p>
                    )}
                    {incidentDetail?.incidentId === incident.id && (
                      <>
                        <div className="detail-heading">
                          <h3>Error description</h3>
                          <span>{incidentDetail.event.environment} · {incidentDetail.event.level}</span>
                        </div>
                        <pre className="error-message"><code>{incidentDetail.event.message || "No error message was recorded."}</code></pre>
                        {incidentDetail.event.stack_trace.length > 0 && (
                          <>
                            <h4>Stack trace</h4>
                            <ol className="stack-frames">
                              {incidentDetail.event.stack_trace.map((frame, index) => (
                                <li key={`${frame.file}-${frame.line}-${index}`}>
                                  <code>{frame.file}:{frame.line}</code>
                                  <span>{frame.function}()</span>
                                </li>
                              ))}
                            </ol>
                          </>
                        )}
                        <small>Latest event · {new Date(incidentDetail.event.received_at).toLocaleString()}</small>
                      </>
                    )}
                  </section>
                )}
                {analysisByIncident[incident.id] && (
                  <section className="ai-result">
                    <div className="row ai-result-heading">
                      <strong><span className="sparkle">✳</span> AI suggestions</strong>
                      <span className={`confidence confidence-${analysisByIncident[incident.id].analysis.confidence}`}>
                        AI estimate: {analysisByIncident[incident.id].analysis.confidence}
                      </span>
                    </div>
                    <p>{analysisByIncident[incident.id].analysis.summary}</p>
                    <h3>Likely causes</h3>
                    <ul>{analysisByIncident[incident.id].analysis.likely_causes.map((cause, index) => <li key={index}>{cause}</li>)}</ul>
                    <h3>Suggested next steps</h3>
                    <ul>{analysisByIncident[incident.id].analysis.recommended_actions.map((action, index) => <li key={index}>{action}</li>)}</ul>
                    <small>Generated by {analysisByIncident[incident.id].model}. Confidence is not calibrated; suggestions may be wrong. Verify before acting.</small>
                  </section>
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
