import React, { useEffect, useMemo, useState } from "react";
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

function App() {
  const [token, setToken] = useState(localStorage.getItem("traceforge_token") || "");
  const [email, setEmail] = useState("demo@example.com");
  const [password, setPassword] = useState("password123");
  const [projectId, setProjectId] = useState(localStorage.getItem("traceforge_project_id") || "");
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [message, setMessage] = useState("");

  const authHeaders = useMemo(
    () => token ? { Authorization: `Bearer ${token}` } : {},
    [token]
  );

  async function api(path: string, options: RequestInit = {}) {
    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...authHeaders,
        ...(options.headers || {}),
      },
    });
    const body = response.status === 204 ? null : await response.json().catch(() => null);
    if (!response.ok) throw new Error(body?.detail || `HTTP ${response.status}`);
    return body;
  }

  async function login() {
    try {
      setMessage("");
      const body = await api("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
        headers: {},
      });
      localStorage.setItem("traceforge_token", body.access_token);
      setToken(body.access_token);
      setMessage("Signed in.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Login failed");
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
      setMessage(error instanceof Error ? error.message : "Registration failed");
    }
  }

  async function loadIncidents() {
    if (!token || !projectId) return;
    try {
      const body = await api(`/api/v1/projects/${projectId}/incidents`);
      setIncidents(body);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to load incidents");
    }
  }

  async function resolveIncident(id: string) {
    await api(`/api/v1/incidents/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "resolved" }),
    });
    await loadIncidents();
  }

  useEffect(() => {
    loadIncidents();
  }, [token, projectId]);

  if (!token) {
    return (
      <main className="shell auth-shell">
        <section className="panel auth-card">
          <div className="eyebrow">TraceForge</div>
          <h1>Production incidents, without the noise.</h1>
          <p>Sign in to inspect grouped exceptions and affected users.</p>
          <label>Email<input value={email} onChange={e => setEmail(e.target.value)} /></label>
          <label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} /></label>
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
        <button className="secondary" onClick={() => {
          localStorage.removeItem("traceforge_token");
          setToken("");
        }}>Sign out</button>
      </header>

      <section className="panel project-picker">
        <label>
          Project ID
          <input
            value={projectId}
            onChange={e => {
              setProjectId(e.target.value);
              localStorage.setItem("traceforge_project_id", e.target.value);
            }}
            placeholder="Paste your project UUID"
          />
        </label>
        <button onClick={loadIncidents}>Refresh</button>
      </section>

      <section className="metrics">
        <div className="panel metric"><span>Open incidents</span><strong>{incidents.filter(i => i.status === "unresolved").length}</strong></div>
        <div className="panel metric"><span>Total occurrences</span><strong>{incidents.reduce((a, i) => a + i.occurrence_count, 0)}</strong></div>
        <div className="panel metric"><span>Affected users</span><strong>{incidents.reduce((a, i) => a + i.affected_user_count, 0)}</strong></div>
      </section>

      <section className="incident-list">
        {incidents.length === 0 ? (
          <div className="panel empty">No incidents yet for this project.</div>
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
              <button onClick={() => resolveIncident(incident.id)}>Resolve</button>
            )}
          </article>
        ))}
      </section>
      {message && <p className="message">{message}</p>}
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
