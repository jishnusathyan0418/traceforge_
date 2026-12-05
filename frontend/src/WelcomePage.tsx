import React, { useState } from "react";

type WelcomePageProps = {
  onSignIn: () => void;
  onCreateAccount: () => void;
  onReturnToDashboard?: () => void;
};

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";
const SDK_INSTALL_COMMAND =
  'pip install "git+https://github.com/jishnusathyan0418/traceforge_@main#subdirectory=sdk-python"';
const PYTHON_EXAMPLE = `import os
from traceforge import TraceForge

traceforge = TraceForge(
    api_key=os.environ["TRACEFORGE_API_KEY"],
    endpoint=os.environ.get(
        "TRACEFORGE_ENDPOINT",
        "${API_URL}/api/v1/events",
    ),
)

try:
    raise RuntimeError("Sample payment request failed")
except RuntimeError as error:
    traceforge.capture_exception(
        error,
        user_id="sample-user",
        release="1.0.0",
    )`;

function WelcomePage({ onSignIn, onCreateAccount, onReturnToDashboard }: WelcomePageProps) {
  const [copied, setCopied] = useState("");
  const signInAction = onReturnToDashboard || onSignIn;
  const createAction = onReturnToDashboard || onCreateAccount;

  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(`${label} copied`);
    } catch {
      setCopied(`Could not copy ${label.toLowerCase()}. Select it and copy manually.`);
    }
  }

  return (
    <main className="welcome-page">
      <header className="site-nav">
        <a className="brand" href="#top" aria-label="TraceForge home">
          <span className="brand-mark">T</span>
          <span>traceforge<span className="brand-period">.</span></span>
        </a>
        <nav className="site-links" aria-label="Main navigation">
          <a href="#how-it-works">How it works</a>
          <a href="#integrate">Integration guide</a>
          <a href="#ai-triage">AI triage</a>
        </nav>
        <div className="site-actions">
          <button className="button-quiet" onClick={signInAction}>
            {onReturnToDashboard ? "Back to dashboard" : "Sign in"}
          </button>
          <button onClick={createAction}>
            {onReturnToDashboard ? "Back to dashboard" : "Create workspace"} <span aria-hidden="true">↗</span>
          </button>
        </div>
      </header>

      <section className="welcome-hero" id="top">
        <div className="hero-copy">
          <div className="eyebrow"><span className="status-dot"></span> Exception monitoring for Python apps</div>
          <h1>Know what broke.<br /><span>Fix what matters.</span></h1>
          <p>
            TraceForge turns raw exceptions into grouped incidents, shows how often
            they happen and who is affected, then gives your team a clear place to investigate.
          </p>
          <div className="hero-actions">
            <button onClick={createAction}>
              {onReturnToDashboard ? "Open your workspace" : "Start with your first project"} <span aria-hidden="true">→</span>
            </button>
            <a className="text-link" href="#how-it-works">See how TraceForge works <span aria-hidden="true">↓</span></a>
          </div>
          <p className="hero-footnote">No monitoring jargon. Connect your app, trigger one test error, and see the full path.</p>
        </div>

        <div className="hero-visual" aria-label="Example TraceForge incident">
          <div className="visual-orbit orbit-one"></div>
          <div className="visual-orbit orbit-two"></div>
          <article className="incident-preview">
            <div className="preview-topline">
              <span className="preview-label"><span className="status-dot danger"></span> NEW INCIDENT</span>
              <span className="preview-status">UNRESOLVED</span>
            </div>
            <div className="preview-icon">!</div>
            <p className="preview-type">PaymentTimeoutError</p>
            <h2>Payment provider did not respond</h2>
            <div className="preview-metrics">
              <div><strong>12</strong><span>events</span></div>
              <div><strong>4</strong><span>users affected</span></div>
              <div><strong>2m</strong><span>last seen</span></div>
            </div>
            <div className="preview-divider"></div>
            <div className="preview-insight">
              <span className="sparkle">✳</span>
              <div>
                <span className="preview-label">AI TRIAGE · EXAMPLE</span>
                <p>Check the payment client timeout and retry policy. This is a lead to investigate, not a confirmed root cause.</p>
              </div>
            </div>
          </article>
          <div className="floating-chip chip-one"><span>↗</span> repeats grouped</div>
          <div className="floating-chip chip-two"><span>✓</span> one place to investigate</div>
        </div>
      </section>

      <section className="how-section content-section" id="how-it-works">
        <div className="section-intro">
          <p className="eyebrow">From exception to action</p>
          <h2>What TraceForge actually does</h2>
          <p>Your app sends an error event. TraceForge groups repeats into one incident so the signal is easier to see.</p>
        </div>
        <div className="flow-grid">
          <article className="flow-card">
            <span className="flow-number">01</span>
            <div className="flow-icon">↗</div>
            <h3>Capture</h3>
            <p>The Python SDK sends the exception type, message, stack frames, and optional release/user metadata.</p>
          </article>
          <article className="flow-card">
            <span className="flow-number">02</span>
            <div className="flow-icon">◎</div>
            <h3>Group the noise</h3>
            <p>Matching errors are grouped by a deterministic fingerprint. Repeats and affected users are counted.</p>
          </article>
          <article className="flow-card">
            <span className="flow-number">03</span>
            <div className="flow-icon">✓</div>
            <h3>Investigate and resolve</h3>
            <p>Review the incident in the dashboard, optionally request AI triage, then resolve or ignore it.</p>
          </article>
        </div>
        <div className="works-note">
          <span className="works-note-icon">i</span>
          <p><strong>Important:</strong> incident grouping is deterministic fingerprinting, not AI. AI triage is a separate, optional analysis you trigger yourself.</p>
        </div>
      </section>

      <section className="integration-section content-section" id="integrate">
        <div className="section-intro">
          <p className="eyebrow">Your first event, step by step</p>
          <h2>Connect a Python app in five steps</h2>
          <p>You need an account, a project API key, and a few lines in the app that should report errors.</p>
        </div>
        <div className="integration-layout">
          <ol className="integration-steps">
            <li>
              <span className="step-index">01</span>
              <div><h3>Create your workspace</h3><p>Create an account, name your organization, then name the project you are monitoring.</p></div>
            </li>
            <li>
              <span className="step-index">02</span>
              <div><h3>Create a project API key</h3><p>TraceForge shows the key once. Copy it now and store it as a secret in the environment where your Python app runs.</p></div>
            </li>
            <li>
              <span className="step-index">03</span>
              <div><h3>Install the SDK</h3><p>This project’s SDK is installed from its Git repository; it is not assumed to be a published PyPI package.</p></div>
            </li>
            <li>
              <span className="step-index">04</span>
              <div><h3>Set two environment values</h3><p>Set the project key and the events endpoint in your Python app’s server environment. Do not commit the key or put it in browser code.</p></div>
            </li>
            <li>
              <span className="step-index">05</span>
              <div><h3>Trigger a sample exception</h3><p>Run the code sample, open your project in TraceForge, and look for the new incident. Send the same error again to see it grouped.</p></div>
            </li>
          </ol>

          <aside className="setup-card">
            <div className="setup-card-heading">
              <span className="mini-kicker">STEP 03 · INSTALL</span>
              <button className="copy-button" onClick={() => void copy(SDK_INSTALL_COMMAND, "Install command")}>
                {copied === "Install command copied" ? "Copied ✓" : "Copy"}
              </button>
            </div>
            <pre className="install-code"><code>{SDK_INSTALL_COMMAND}</code></pre>
            <div className="setup-divider"></div>
            <div className="setup-card-heading">
              <span className="mini-kicker">STEP 04 · ADD TO YOUR APP</span>
              <button className="copy-button" onClick={() => void copy(PYTHON_EXAMPLE, "Python example")}>
                {copied === "Python example copied" ? "Copied ✓" : "Copy"}
              </button>
            </div>
            <pre className="python-code"><code>{PYTHON_EXAMPLE}</code></pre>
            <div className="env-box">
              <span className="mini-kicker">SET THESE IN YOUR PYTHON APP HOST</span>
              <p><code>TRACEFORGE_API_KEY</code> = the key copied from your project</p>
              <p><code>TRACEFORGE_ENDPOINT</code> = <code>{API_URL}/api/v1/events</code></p>
            </div>
            {copied && <p className="copy-feedback" role="status">{copied}</p>}
          </aside>
        </div>
        <div className="works-note integration-api-note">
          <span className="works-note-icon">↗</span>
          <p><strong>Using another language?</strong> The backend also accepts JSON at <code>{API_URL}/api/v1/events</code> with the header <code>Authorization: TraceForge &lt;project-key&gt;</code>. See the live <a href={`${API_URL}/docs`} target="_blank" rel="noreferrer">API documentation</a>. The included SDK is specifically for Python.</p>
        </div>
      </section>

      <section className="sample-section content-section">
        <div className="sample-copy">
          <p className="eyebrow">A concrete example</p>
          <h2>What happens when your code raises an error?</h2>
          <p>
            The SDK sends one event with the exception and its stack frames. TraceForge
            accepts it, groups matching events, and makes the incident visible in your project.
          </p>
          <div className="sample-result">
            <span className="result-mark">✓</span>
            <div><strong>Expected result</strong><p>A new <code>RuntimeError</code> incident with its occurrence count and affected-user count.</p></div>
          </div>
        </div>
        <div className="sample-terminal">
          <div className="terminal-bar"><span></span><span></span><span></span><p>your_app.py</p></div>
          <pre><code><span className="syntax-muted">try:</span>{"\n"}    <span className="syntax-keyword">raise</span> RuntimeError(<span className="syntax-string">"Sample payment request failed"</span>){"\n"}<span className="syntax-muted">except</span> RuntimeError <span className="syntax-keyword">as</span> error:{"\n"}    traceforge.capture_exception(error, user_id=<span className="syntax-string">"sample-user"</span>)</code></pre>
          <div className="terminal-result"><span className="status-dot danger"></span><span>RuntimeError</span><span className="terminal-arrow">→</span><strong>Incident created</strong></div>
        </div>
      </section>

      <section className="ai-section content-section" id="ai-triage">
        <div className="ai-copy">
          <p className="eyebrow"><span className="sparkle">✳</span> Optional · user-triggered</p>
          <h2>Get a debugging lead, not another alert.</h2>
          <p>Ask Gemini to summarize one incident, suggest likely causes, and give safe next debugging steps. It does not execute code or change your application.</p>
          <ul className="ai-points">
            <li><span>✓</span> Uses the selected incident only when you click Analyze.</li>
            <li><span>✓</span> Does not send user IDs, release metadata, or event context.</li>
            <li><span>✓</span> Requires an API key on the TraceForge backend, never in the browser.</li>
          </ul>
          <a className="text-link" href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">Get a Gemini API key <span aria-hidden="true">↗</span></a>
        </div>
        <div className="ai-setup-card">
          <div className="ai-model-tag"><span className="sparkle">✳</span> GEMINI 4 HYDROGEN</div>
          <h3>Free tier for trying it out</h3>
          <p>Google currently lists a no-cost tier with usage limits. Add <code>GEMINI_API_KEY</code> to the TraceForge API service environment to enable triage.</p>
          <div className="privacy-warning">
            <span className="warning-icon">!</span>
            <p><strong>Read before using real incidents.</strong> Google says <a href="https://ai.google.dev/gemini-api/docs/pricing" target="_blank" rel="noreferrer">free-tier prompts may be used to improve its products</a>. Redaction is best-effort. Do not send secrets or personal data; AI suggestions can be wrong.</p>
          </div>
          <p className="ai-disclosure">Every analysis requires explicit confirmation. Set <code>GEMINI_MODEL</code> only if you intentionally choose a different supported model.</p>
        </div>
      </section>

      <section className="closing-cta">
        <p className="eyebrow">Ready when you are</p>
        <h2>Make the next error easier to understand.</h2>
        <p>Create a workspace, connect a project, and send a safe sample exception.</p>
        <button onClick={createAction}>
          {onReturnToDashboard ? "Return to your workspace" : "Create your TraceForge workspace"} <span aria-hidden="true">→</span>
        </button>
        {!onReturnToDashboard && (
          <p className="cta-login">Already have an account? <button className="inline-button" onClick={onSignIn}>Sign in</button></p>
        )}
      </section>

      <footer className="welcome-footer">
        <a className="brand" href="#top"><span className="brand-mark">T</span><span>traceforge<span className="brand-period">.</span></span></a>
        <span>Capture clearly. Group intelligently. Resolve confidently.</span>
        <a href="#top">Back to top ↑</a>
      </footer>
    </main>
  );
}

export default WelcomePage;
