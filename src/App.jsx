import { useState, useEffect } from "react";

const FLAVORS = [
  { id: "javascript", label: "JavaScript" },
  { id: "python", label: "Python" },
  { id: "php", label: "PHP" },
  { id: "go", label: "Go" },
];

const FREE_LIMIT = 5;
const STRIPE_PAYMENT_LINK = "https://buy.stripe.com/YOUR_PAYMENT_LINK"; // Replace with your Stripe link

function getTodayKey() {
  return "rg_count_" + new Date().toISOString().slice(0, 10);
}

function getUsageCount() {
  return parseInt(localStorage.getItem(getTodayKey()) || "0");
}

function incrementUsage() {
  const key = getTodayKey();
  localStorage.setItem(key, (getUsageCount() + 1).toString());
}

function isPro() {
  return localStorage.getItem("rg_pro") === "true";
}

function getHistory() {
  try { return JSON.parse(localStorage.getItem("rg_history") || "[]"); }
  catch { return []; }
}

function saveToHistory(entry) {
  const history = getHistory();
  const updated = [entry, ...history.filter(h => h.pattern !== entry.pattern)].slice(0, 10);
  localStorage.setItem("rg_history", JSON.stringify(updated));
}

function getExportSnippet(pattern, flavor) {
  switch (flavor) {
    case "python": return `import re\n\npattern = re.compile(r"${pattern}")\nmatches = pattern.findall(your_string)`;
    case "php": return `<?php\n$pattern = '/${pattern}/g';\npreg_match_all($pattern, $string, $matches);`;
    case "go": return `import "regexp"\n\nre := regexp.MustCompile(\`${pattern}\`)\nmatches := re.FindAllString(input, -1)`;
    default: return `const regex = /${pattern}/g;\nconst matches = text.match(regex);`;
  }
}

export default function RegexBuilder() {
  const [description, setDescription] = useState("");
  const [pattern, setPattern] = useState("");
  const [breakdown, setBreakdown] = useState([]);
  const [testInput, setTestInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [flavor, setFlavor] = useState("javascript");
  const [history, setHistory] = useState(getHistory());
  const [usageCount, setUsageCount] = useState(getUsageCount());
  const [showExport, setShowExport] = useState(false);
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState("builder"); // builder | history

  const pro = isPro();
  const remaining = FREE_LIMIT - usageCount;
  const canGenerate = pro || remaining > 0;

  useEffect(() => {
    // Check if returning from Stripe with ?pro=true
    const params = new URLSearchParams(window.location.search);
    if (params.get("pro") === "true") {
      localStorage.setItem("rg_pro", "true");
      window.history.replaceState({}, "", "/");
    }
  }, []);

  const generate = async () => {
    if (!description.trim() || !canGenerate) return;
    setLoading(true);
    setError("");
    setPattern("");
    setBreakdown([]);
    setShowExport(false);

    try {
      const res = await fetch("/.netlify/functions/generate-regex", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description, flavor }),
      });
      const data = await res.json();

      if (data.error) {
        setError("Error: " + data.error);
      } else if (data.pattern) {
        setPattern(data.pattern);
        setBreakdown(data.breakdown || []);
        incrementUsage();
        setUsageCount(getUsageCount());
        const entry = { description, pattern: data.pattern, flavor, date: new Date().toLocaleDateString() };
        saveToHistory(entry);
        setHistory(getHistory());
      } else {
        setError("No pattern returned. Try rephrasing.");
      }
    } catch (e) {
      setError("Network error: " + e.message);
    }

    setLoading(false);
  };

  const getHighlights = () => {
    if (!testInput || !pattern) return [{ text: testInput, match: false }];
    try {
      const parts = [];
      let last = 0;
      for (const m of testInput.matchAll(new RegExp(pattern, "g"))) {
        if (m.index > last) parts.push({ text: testInput.slice(last, m.index), match: false });
        parts.push({ text: m[0], match: true });
        last = m.index + m[0].length;
      }
      if (last < testInput.length) parts.push({ text: testInput.slice(last), match: false });
      return parts.length ? parts : [{ text: testInput, match: false }];
    } catch { return [{ text: testInput, match: false }]; }
  };

  const matchCount = () => {
    if (!testInput || !pattern) return 0;
    try { return [...testInput.matchAll(new RegExp(pattern, "g"))].length; }
    catch { return 0; }
  };

  const copyPattern = (p) => {
    navigator.clipboard.writeText(`/${p}/g`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const loadFromHistory = (entry) => {
    setDescription(entry.description);
    setPattern(entry.pattern);
    setFlavor(entry.flavor);
    setTab("builder");
  };

  return (
    <div style={{ minHeight: "100vh", background: "#f5f5f0", fontFamily: "system-ui, sans-serif" }}>

      {/* Header */}
      <div style={{ background: "#111", padding: "14px 24px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ color: "#fff", fontWeight: 700, fontSize: 16 }}>⚡ Regex Builder</span>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {!pro && (
            <span style={{ fontSize: 12, color: "#888" }}>
              {remaining > 0 ? `${remaining} free left today` : "Limit reached"}
            </span>
          )}
          {pro
            ? <span style={{ fontSize: 12, background: "#4ade80", color: "#111", padding: "3px 10px", borderRadius: 20, fontWeight: 600 }}>PRO</span>
            : <a href={STRIPE_PAYMENT_LINK} style={{ fontSize: 13, background: "#4ade80", color: "#111", padding: "6px 14px", borderRadius: 6, fontWeight: 600, textDecoration: "none" }}>
                Upgrade $9/mo
              </a>
          }
        </div>
      </div>

      <div style={{ maxWidth: 680, margin: "0 auto", padding: "32px 20px" }}>

        {/* Tabs */}
        <div style={{ display: "flex", gap: 4, marginBottom: 24, borderBottom: "1px solid #ddd" }}>
          {["builder", "history"].map(t => (
            <button key={t} onClick={() => setTab(t)} style={{
              padding: "8px 18px", border: "none", background: "transparent", cursor: "pointer",
              fontWeight: 600, fontSize: 14, textTransform: "capitalize",
              color: tab === t ? "#111" : "#999",
              borderBottom: tab === t ? "2px solid #111" : "2px solid transparent",
              marginBottom: -1,
            }}>
              {t} {t === "history" && history.length > 0 && `(${history.length})`}
            </button>
          ))}
        </div>

        {/* Builder Tab */}
        {tab === "builder" && (
          <>
            {/* Paywall banner */}
            {!pro && remaining <= 0 && (
              <div style={{ background: "#fff8e1", border: "1px solid #ffd54f", borderRadius: 8, padding: "14px 16px", marginBottom: 20, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span style={{ fontSize: 14, color: "#795548" }}>You've used all 5 free generations today.</span>
                <a href={STRIPE_PAYMENT_LINK} style={{ fontSize: 13, background: "#111", color: "#fff", padding: "7px 14px", borderRadius: 6, fontWeight: 600, textDecoration: "none" }}>
                  Upgrade $9/mo →
                </a>
              </div>
            )}

            {/* Flavor selector */}
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: "#555", display: "block", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                Language / Flavor
              </label>
              <div style={{ display: "flex", gap: 8 }}>
                {FLAVORS.map(f => (
                  <button key={f.id} onClick={() => setFlavor(f.id)} style={{
                    padding: "6px 14px", borderRadius: 6, border: "1.5px solid",
                    borderColor: flavor === f.id ? "#111" : "#ddd",
                    background: flavor === f.id ? "#111" : "#fff",
                    color: flavor === f.id ? "#fff" : "#555",
                    fontSize: 13, fontWeight: 500, cursor: "pointer",
                  }}>
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Description input */}
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: "#555", display: "block", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                Describe your pattern
              </label>
              <textarea
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="e.g. match a valid email address"
                rows={3}
                style={{
                  width: "100%", padding: "12px 14px", borderRadius: 8, border: "1.5px solid #ddd",
                  fontSize: 15, background: "#fff", color: "#111", resize: "none",
                  fontFamily: "inherit", outline: "none", lineHeight: 1.5,
                }}
              />
            </div>

            <button
              onClick={generate}
              disabled={loading || !description.trim() || !canGenerate}
              style={{
                width: "100%", padding: "12px", borderRadius: 8, border: "none",
                background: loading || !description.trim() || !canGenerate ? "#ccc" : "#111",
                color: "#fff", fontSize: 15, fontWeight: 600,
                cursor: loading || !description.trim() || !canGenerate ? "not-allowed" : "pointer",
                marginBottom: 24,
              }}
            >
              {loading ? "Generating…" : "Generate Regex"}
            </button>

            {error && (
              <div style={{ background: "#fff0f0", border: "1px solid #f5c5c5", borderRadius: 8, padding: "12px 14px", fontSize: 13, color: "#c00", marginBottom: 16, wordBreak: "break-word" }}>
                {error}
              </div>
            )}

            {pattern && (
              <>
                {/* Pattern */}
                <div style={{ background: "#111", borderRadius: 8, padding: "16px 18px", marginBottom: 12 }}>
                  <div style={{ fontSize: 11, color: "#666", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.08em" }}>Pattern</div>
                  <code style={{ fontSize: 15, color: "#4ade80", wordBreak: "break-all" }}>/{pattern}/g</code>
                  <div style={{ float: "right", display: "flex", gap: 8 }}>
                    <button onClick={() => copyPattern(pattern)} style={{ background: "transparent", border: "1px solid #333", borderRadius: 5, color: copied ? "#4ade80" : "#888", fontSize: 12, padding: "3px 10px", cursor: "pointer" }}>
                      {copied ? "Copied!" : "Copy"}
                    </button>
                    <button onClick={() => setShowExport(!showExport)} style={{ background: "transparent", border: "1px solid #333", borderRadius: 5, color: "#888", fontSize: 12, padding: "3px 10px", cursor: "pointer" }}>
                      Export
                    </button>
                  </div>
                </div>

                {/* Export snippet */}
                {showExport && (
                  <div style={{ background: "#1a1a2e", borderRadius: 8, padding: "14px 16px", marginBottom: 12 }}>
                    <div style={{ fontSize: 11, color: "#666", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.08em" }}>{flavor} snippet</div>
                    <pre style={{ fontSize: 13, color: "#a5f3fc", margin: 0, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                      {getExportSnippet(pattern, flavor)}
                    </pre>
                    <button onClick={() => navigator.clipboard.writeText(getExportSnippet(pattern, flavor))} style={{ marginTop: 10, background: "transparent", border: "1px solid #333", borderRadius: 5, color: "#888", fontSize: 12, padding: "3px 10px", cursor: "pointer" }}>
                      Copy snippet
                    </button>
                  </div>
                )}

                {/* Breakdown */}
                {breakdown.length > 0 && (
                  <div style={{ background: "#fff", border: "1px solid #e5e5e5", borderRadius: 8, padding: "16px 18px", marginBottom: 12 }}>
                    <div style={{ fontSize: 11, color: "#999", marginBottom: 12, textTransform: "uppercase", letterSpacing: "0.08em" }}>Breakdown</div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      {breakdown.map((b, i) => (
                        <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                          <code style={{ background: "#f0fdf4", color: "#15803d", padding: "2px 8px", borderRadius: 5, fontSize: 13, fontWeight: 600, whiteSpace: "nowrap", flexShrink: 0 }}>
                            {b.token}
                          </code>
                          <span style={{ fontSize: 13, color: "#555", lineHeight: 1.6 }}>{b.explanation}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Live test */}
                <div style={{ background: "#fff", border: "1px solid #e5e5e5", borderRadius: 8, padding: "16px 18px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                    <div style={{ fontSize: 11, color: "#999", textTransform: "uppercase", letterSpacing: "0.08em" }}>Live Test</div>
                    {testInput && (
                      <span style={{ fontSize: 12, background: matchCount() > 0 ? "#f0fdf4" : "#fafafa", color: matchCount() > 0 ? "#15803d" : "#999", padding: "2px 8px", borderRadius: 20, border: `1px solid ${matchCount() > 0 ? "#bbf7d0" : "#e5e5e5"}` }}>
                        {matchCount()} match{matchCount() !== 1 ? "es" : ""}
                      </span>
                    )}
                  </div>
                  <textarea
                    value={testInput}
                    onChange={e => setTestInput(e.target.value)}
                    placeholder="Paste some text to test against…"
                    rows={3}
                    style={{ width: "100%", padding: "10px 12px", borderRadius: 6, border: "1px solid #e5e5e5", fontSize: 14, background: "#fafafa", color: "#111", resize: "none", fontFamily: "monospace", outline: "none", lineHeight: 1.6, marginBottom: 10 }}
                  />
                  {testInput && (
                    <div style={{ fontSize: 14, fontFamily: "monospace", lineHeight: 1.8, padding: "10px 12px", background: "#fafafa", borderRadius: 6, border: "1px solid #e5e5e5", wordBreak: "break-word" }}>
                      {getHighlights().map((part, i) =>
                        part.match
                          ? <mark key={i} style={{ background: "#fef08a", color: "#111", borderRadius: 2, padding: "0 1px" }}>{part.text}</mark>
                          : <span key={i}>{part.text}</span>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </>
        )}

        {/* History Tab */}
        {tab === "history" && (
          <div>
            {history.length === 0
              ? <p style={{ color: "#999", fontSize: 14 }}>No history yet. Generate some patterns first.</p>
              : history.map((entry, i) => (
                <div key={i} onClick={() => loadFromHistory(entry)} style={{ background: "#fff", border: "1px solid #e5e5e5", borderRadius: 8, padding: "14px 16px", marginBottom: 10, cursor: "pointer" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                    <span style={{ fontSize: 13, color: "#555" }}>{entry.description}</span>
                    <span style={{ fontSize: 11, color: "#bbb" }}>{entry.date}</span>
                  </div>
                  <code style={{ fontSize: 13, color: "#15803d" }}>/{entry.pattern}/g</code>
                  <span style={{ marginLeft: 10, fontSize: 11, background: "#f5f5f5", padding: "2px 6px", borderRadius: 4, color: "#888" }}>{entry.flavor}</span>
                </div>
              ))
            }
          </div>
        )}
      </div>
    </div>
  );
}