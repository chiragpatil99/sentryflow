import React, { useState, useEffect, useRef } from 'react';
import { 
  UploadCloud, 
  FileText, 
  Terminal, 
  Check, 
  Copy, 
  Trash2, 
  Activity, 
  AlertTriangle, 
  Search, 
  Sparkles, 
  Database, 
  Cpu, 
  Globe, 
  Plus, 
  RefreshCw,
  AlertOctagon,
  Info
} from 'lucide-react';

const BACKEND_URL = 'http://localhost:8000';

function App() {
  // State variables
  const [history, setHistory] = useState([]);
  const [activeAnalysis, setActiveAnalysis] = useState(null);
  const [examples, setExamples] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  
  const [useRawText, setUseRawText] = useState(false);
  const [rawText, setRawText] = useState('');
  const [filenameInput, setFilenameInput] = useState('application-error.log');
  
  const [backendStatus, setBackendStatus] = useState({ gemini_active: false, provider: 'Loading...' });
  const [activeAnomalyLine, setActiveAnomalyLine] = useState(null);
  const [remediationChecked, setRemediationChecked] = useState({});
  const [logSearchQuery, setLogSearchQuery] = useState('');
  const [copiedStepIndex, setCopiedStepIndex] = useState(null);
  const [errorBanner, setErrorBanner] = useState(null);

  const fileInputRef = useRef(null);

  // Load baseline configurations
  useEffect(() => {
    fetchStatus();
    fetchHistory();
    fetchExamples();
  }, []);

  const fetchStatus = async () => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/status`);
      if (res.ok) {
        const data = await res.json();
        setBackendStatus(data);
      }
    } catch (err) {
      console.error("Failed to connect to backend status API", err);
      setBackendStatus({ gemini_active: false, provider: "Offline (Connection Failed)" });
    }
  };

  const fetchHistory = async () => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/history`);
      if (res.ok) {
        const data = await res.json();
        setHistory(data);
      }
    } catch (err) {
      console.error("Failed to fetch history", err);
    }
  };

  const fetchExamples = async () => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/examples`);
      if (res.ok) {
        const data = await res.json();
        setExamples(data);
      }
    } catch (err) {
      console.error("Failed to fetch pre-baked examples", err);
    }
  };

  // Select a historical item and fetch its details (with raw logs)
  const selectHistoryItem = async (id) => {
    setIsLoading(true);
    setErrorBanner(null);
    try {
      const res = await fetch(`${BACKEND_URL}/api/history/${id}`);
      if (res.ok) {
        const data = await res.json();
        setActiveAnalysis(data);
        setActiveAnomalyLine(null);
        setLogSearchQuery('');
      } else {
        setErrorBanner("Failed to retrieve incident details from server.");
      }
    } catch (err) {
      setErrorBanner("Network error reading incident details.");
    } finally {
      setIsLoading(false);
    }
  };

  // Delete history item
  const deleteHistoryItem = async (e, id) => {
    e.stopPropagation();
    try {
      const res = await fetch(`${BACKEND_URL}/api/history/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setHistory(prev => prev.filter(item => item.id !== id));
        if (activeAnalysis && activeAnalysis.id === id) {
          setActiveAnalysis(null);
        }
      }
    } catch (err) {
      console.error("Failed to delete history item", err);
    }
  };

  // Load a pre-baked example log into the paste container
  const loadExampleIncident = async (id) => {
    setIsLoading(true);
    try {
      const res = await fetch(`${BACKEND_URL}/api/examples/${id}`);
      if (res.ok) {
        const data = await res.json();
        setRawText(data.logs);
        setFilenameInput(`${id}-prod-crash.log`);
        setUseRawText(true);
        setActiveAnalysis(null);
      }
    } catch (err) {
      console.error("Failed to load example detail", err);
    } finally {
      setIsLoading(false);
    }
  };

  // Instantly analyze a pre-baked example log
  const quickAnalyzeExample = async (id) => {
    setIsLoading(true);
    setErrorBanner(null);
    try {
      const res = await fetch(`${BACKEND_URL}/api/examples/${id}`);
      if (!res.ok) throw new Error("Failed to load example");
      const data = await res.json();
      
      // Post it to analyze
      const formData = new FormData();
      formData.append('raw_logs', data.logs);
      formData.append('filename', `${id}-prebaked.log`);

      const analyzeRes = await fetch(`${BACKEND_URL}/api/analyze`, {
        method: 'POST',
        body: formData
      });

      if (analyzeRes.ok) {
        const result = await analyzeRes.json();
        // Load detailed results
        await selectHistoryItem(result.id);
        fetchHistory();
      } else {
        setErrorBanner("Failed to analyze logs.");
      }
    } catch (err) {
      setErrorBanner("Failed to execute quick analysis.");
    } finally {
      setIsLoading(false);
    }
  };

  // File Upload Handlers
  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    setErrorBanner(null);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      uploadFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e) => {
    setErrorBanner(null);
    if (e.target.files && e.target.files[0]) {
      uploadFile(e.target.files[0]);
    }
  };

  const uploadFile = async (file) => {
    setIsLoading(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await fetch(`${BACKEND_URL}/api/analyze`, {
        method: 'POST',
        body: formData
      });

      if (res.ok) {
        const result = await res.json();
        // Fetch full detail with raw logs
        await selectHistoryItem(result.id);
        fetchHistory();
      } else {
        const errData = await res.json();
        setErrorBanner(errData.detail || "Error occurred during file analysis.");
      }
    } catch (err) {
      setErrorBanner("Could not reach backend server to analyze logs.");
    } finally {
      setIsLoading(false);
    }
  };

  // Raw text submission
  const handleTextAnalyze = async () => {
    if (!rawText.trim()) return;
    setIsLoading(true);
    setErrorBanner(null);
    const formData = new FormData();
    formData.append('raw_logs', rawText);
    formData.append('filename', filenameInput || 'paste-input.log');

    try {
      const res = await fetch(`${BACKEND_URL}/api/analyze`, {
        method: 'POST',
        body: formData
      });

      if (res.ok) {
        const result = await res.json();
        await selectHistoryItem(result.id);
        fetchHistory();
      } else {
        const errData = await res.json();
        setErrorBanner(errData.detail || "Error occurred during text analysis.");
      }
    } catch (err) {
      setErrorBanner("Failed to upload logs to server.");
    } finally {
      setIsLoading(false);
    }
  };

  // Copy code blocks utility
  const copyToClipboard = (text, index) => {
    navigator.clipboard.writeText(text);
    setCopiedStepIndex(index);
    setTimeout(() => setCopiedStepIndex(null), 2000);
  };

  // Toggle checklist checkbox
  const toggleRemediationStep = (analysisId, stepIndex) => {
    const key = `${analysisId}_${stepIndex}`;
    setRemediationChecked(prev => ({
      ...prev,
      [key]: !prev[key]
    }));
  };

  // Get matching icon for log type
  const getLogTypeIcon = (type) => {
    switch (type?.toLowerCase()) {
      case 'database': return <Database size={16} className="text-blue-400" />;
      case 'web': return <Globe size={16} className="text-emerald-400" />;
      case 'application': return <Cpu size={16} className="text-violet-400" />;
      default: return <FileText size={16} className="text-slate-400" />;
    }
  };

  // Parse lines to render in Code Editor Explorer
  const getParsedLogLines = () => {
    if (!activeAnalysis || !activeAnalysis.raw_logs) return [];
    
    const lines = activeAnalysis.raw_logs.split('\n');
    return lines.map((content, idx) => {
      const lineNum = idx + 1;
      // Match anomalies by line number
      const matchingAnomaly = activeAnalysis.anomalies.find(
        a => a.line_number === lineNum
      );
      
      // Determine line type highlighting if no explicit anomaly mapping
      let highlightClass = '';
      if (matchingAnomaly) {
        highlightClass = matchingAnomaly.reason.includes('Error') || matchingAnomaly.reason.includes('exhaustion') || matchingAnomaly.reason.includes('crashed') || matchingAnomaly.reason.includes('crashed') || matchingAnomaly.reason.includes('OOM') 
          ? 'error-highlight' 
          : 'warn-highlight';
      } else {
        const lower = content.toLowerCase();
        if (lower.includes('error') || lower.includes('fatal') || lower.includes('exception')) {
          highlightClass = 'error-highlight';
        } else if (lower.includes('warn') || lower.includes('warning')) {
          highlightClass = 'warn-highlight';
        }
      }
      
      return {
        lineNum,
        content,
        highlightClass,
        anomaly: matchingAnomaly
      };
    });
  };

  const parsedLogLines = getParsedLogLines();

  // Filter parsed log lines based on search query
  const filteredLogLines = logSearchQuery.trim()
    ? parsedLogLines.filter(line => 
        line.content.toLowerCase().includes(logSearchQuery.toLowerCase()) ||
        (line.anomaly && line.anomaly.reason.toLowerCase().includes(logSearchQuery.toLowerCase()))
      )
    : parsedLogLines;

  // Active anomaly detail (from clicking highlighted line)
  const selectedAnomaly = activeAnomalyLine !== null 
    ? activeAnalysis?.anomalies.find(a => a.line_number === activeAnomalyLine)
    : null;

  // Pie chart variables
  const errors = activeAnalysis?.metrics?.error_count || 0;
  const warnings = activeAnalysis?.metrics?.warning_count || 0;
  const totalLogs = errors + warnings || 1; // avoid divide by zero
  const errorPercentage = Math.round((errors / totalLogs) * 100);
  const warningPercentage = Math.round((warnings / totalLogs) * 100);

  // SVG calculations for a beautiful donut chart
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffsetError = circumference - (errors / (errors + warnings || 1)) * circumference;
  const strokeDashoffsetWarning = circumference - (warnings / (errors + warnings || 1)) * circumference;

  return (
    <div className="app-container">
      {/* Sidebar Panel */}
      <aside className="sidebar">
        <div className="logo-container">
          <div className="logo-icon">AI</div>
          <div className="logo-text">
            <h1>SentryFlow</h1>
            <p>Incident Analyzer</p>
          </div>
        </div>

        {/* Example Demos section */}
        <div className="sidebar-section">
          <h3>Load Demo Incidents</h3>
          {examples.map(ex => (
            <button 
              key={ex.id} 
              className="example-button"
              onClick={() => loadExampleIncident(ex.id)}
            >
              {getLogTypeIcon(ex.log_type)}
              <span>{ex.title}</span>
            </button>
          ))}
        </div>

        {/* History Library section */}
        <div className="sidebar-section" style={{ flexGrow: 1 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3>Analysis Library</h3>
            <button 
              onClick={fetchHistory}
              style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              title="Refresh History"
            >
              <RefreshCw size={12} />
            </button>
          </div>
          <div className="history-list">
            {history.length === 0 ? (
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', padding: '1rem 0' }}>
                No past incident reports saved.
              </p>
            ) : (
              history.map(item => (
                <div 
                  key={item.id} 
                  className={`history-item ${activeAnalysis?.id === item.id ? 'active' : ''}`}
                  onClick={() => selectHistoryItem(item.id)}
                >
                  <span className="history-title">{item.filename}</span>
                  <div className="history-meta">
                    <span className={`severity-badge ${item.severity}`} style={{ fontSize: '0.6rem', padding: '0.1rem 0.4rem' }}>
                      {item.severity}
                    </span>
                    <span>{item.metrics?.log_type}</span>
                  </div>
                  <Trash2 
                    size={12} 
                    className="history-delete"
                    onClick={(e) => deleteHistoryItem(e, item.id)}
                  />
                </div>
              ))
            )}
          </div>
        </div>

        {/* Backend status indicators */}
        <div className="status-box">
          <div className="status-indicator">
            <span className={`status-dot ${backendStatus.gemini_active ? 'active' : 'fallback'}`}></span>
            <span className="status-text">{backendStatus.provider}</span>
          </div>
          <p style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>
            {backendStatus.gemini_active 
              ? 'Using Gemini 1.5 Flash for high precision deep diagnostics.' 
              : 'Rule-based local heuristics analyzer is handling processing.'}
          </p>
        </div>
      </aside>

      {/* Main Panel */}
      <main className="main-content">
        <header className="dashboard-header">
          <div className="dashboard-title">
            <h2>Operations Room</h2>
            <p>Upload raw software trace records and isolate root causes instantly.</p>
          </div>
          
          {activeAnalysis && (
            <button 
              className="btn btn-secondary"
              onClick={() => {
                setActiveAnalysis(null);
                setRawText('');
              }}
              style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
            >
              <Plus size={16} /> Analyze New File
            </button>
          )}
        </header>

        {/* Error notification banner */}
        {errorBanner && (
          <div className="fallback-banner" style={{ border: '1px solid var(--sev-critical)', color: 'var(--sev-critical)', background: 'var(--sev-critical-bg)' }}>
            <AlertOctagon size={16} />
            <span>{errorBanner}</span>
          </div>
        )}

        {/* Backend Fallback Alert Banner */}
        {activeAnalysis && activeAnalysis.is_mock && (
          <div className="fallback-banner">
            <Info size={16} />
            <div>
              <strong>Rule-Based Parser Fallback:</strong> The analyzer processed this using localized heuristics because no <code>GEMINI_API_KEY</code> is loaded. To enable intelligent deep learning analysis, please supply a key in the backend environmental configs.
            </div>
          </div>
        )}

        {/* Ingestion Panel / Upload Screen (if no analysis selected) */}
        {!activeAnalysis && !isLoading && (
          <div className="upload-container" style={{ animation: 'fadeIn 0.4s ease-out' }}>
            <div 
              className={`dropzone ${isDragOver ? 'dragover' : ''}`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current.click()}
            >
              <input 
                type="file" 
                ref={fileInputRef} 
                style={{ display: 'none' }} 
                onChange={handleFileChange}
                accept=".log,.txt,.json,.csv"
              />
              <UploadCloud size={48} className="dropzone-icon" />
              <h3>Drag and Drop Trace log file here</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                Supports standard .log, .txt, .json files (max 10MB)
              </p>
              <span className="btn btn-primary" style={{ marginTop: '0.5rem' }}>Browse Workspace</span>
            </div>

            {/* Quick Demo Analysis Shortcuts */}
            <div style={{ marginTop: '1rem' }}>
              <h3 style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginBottom: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Or Run Quick Sandbox Tests
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '1rem' }}>
                {examples.map(ex => (
                  <div key={ex.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', padding: '1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      {getLogTypeIcon(ex.log_type)}
                      <h4 style={{ fontSize: '0.85rem', fontWeight: 600 }}>{ex.title}</h4>
                    </div>
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', flexGrow: 1 }}>{ex.description}</p>
                    <button 
                      className="btn btn-secondary" 
                      style={{ padding: '0.4rem', fontSize: '0.75rem', marginTop: '0.5rem' }}
                      onClick={() => quickAnalyzeExample(ex.id)}
                    >
                      Instant Run
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <button 
              className="textarea-toggle" 
              onClick={() => setUseRawText(!useRawText)}
              style={{ marginTop: '1rem' }}
            >
              <Terminal size={14} /> {useRawText ? "Hide paste input option" : "Or paste raw trace logs directly"}
            </button>

            {useRawText && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', animation: 'fadeIn 0.3s ease-out' }}>
                <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                  <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Log Name identifier:</label>
                  <input 
                    type="text" 
                    value={filenameInput} 
                    onChange={(e) => setFilenameInput(e.target.value)}
                    style={{
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--border-color)',
                      color: 'var(--text-primary)',
                      padding: '0.3rem 0.6rem',
                      borderRadius: '6px',
                      fontSize: '0.8rem',
                      fontFamily: 'var(--font-mono)'
                    }}
                  />
                </div>
                <textarea 
                  className="text-input-area"
                  placeholder="Paste terminal trace, exception stack trace, web logs, database logs here..."
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                />
                <div className="button-group">
                  <button 
                    className="btn btn-secondary"
                    onClick={() => {
                      setRawText('');
                      setUseRawText(false);
                    }}
                  >
                    Cancel
                  </button>
                  <button 
                    className="btn btn-primary"
                    onClick={handleTextAnalyze}
                    disabled={!rawText.trim()}
                    style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                  >
                    <Sparkles size={16} /> Run Diagnostics
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Loading Spinner View */}
        {isLoading && (
          <div className="loading-panel">
            <div className="spinner"></div>
            <div style={{ textAlign: 'center' }}>
              <h3 style={{ fontWeight: 600 }}>Analyzing Incident Logs...</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '0.25rem' }}>
                Structuring exception timelines, assessing severities, and compiling remediation playbooks.
              </p>
            </div>
          </div>
        )}

        {/* Detailed Results View */}
        {activeAnalysis && !isLoading && (
          <div className="results-grid">
            {/* Left Grid: Incident reports and Log explorer */}
            <div className="results-left">
              {/* Overview Card */}
              <div className="card">
                <div className="overview-card-header">
                  <div className="overview-meta">
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      Incident File: {activeAnalysis.filename}
                    </span>
                    <h3>{activeAnalysis.summary}</h3>
                  </div>
                  <span className={`severity-badge ${activeAnalysis.severity}`}>
                    {activeAnalysis.severity}
                  </span>
                </div>
                <p className="summary-text">
                  <strong>Justification:</strong> {activeAnalysis.severity_justification}
                </p>
              </div>

              {/* Root Cause Card */}
              <div className="card">
                <h3 className="card-title">
                  <Activity size={16} style={{ color: 'var(--accent-pink)' }} /> 
                  Root Cause Analysis (RCA)
                </h3>
                <div className="rca-content">
                  <p style={{ whiteSpace: 'pre-line' }}>{activeAnalysis.root_cause}</p>
                </div>
              </div>

              {/* Log Explorer Card */}
              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 className="card-title" style={{ borderBottom: 'none', paddingBottom: 0, marginBottom: 0 }}>
                    <Terminal size={16} style={{ color: 'var(--accent-indigo)' }} /> 
                    Anomalies & Log Explorer
                  </h3>
                  
                  {/* Search filter input */}
                  <div style={{ position: 'relative', width: '220px' }}>
                    <Search size={14} style={{ position: 'absolute', left: '0.5rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                    <input 
                      type="text" 
                      placeholder="Search log lines..."
                      value={logSearchQuery}
                      onChange={(e) => setLogSearchQuery(e.target.value)}
                      style={{
                        width: '100%',
                        background: 'var(--bg-secondary)',
                        border: '1px solid var(--border-color)',
                        color: 'var(--text-primary)',
                        padding: '0.3rem 0.6rem 0.3rem 1.8rem',
                        borderRadius: '6px',
                        fontSize: '0.75rem',
                      }}
                    />
                  </div>
                </div>

                <div className="log-explorer-container">
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    Highlighted rows represent errors or AI flagged anomalies. Click any highlighted row to view SRE explanations.
                  </p>

                  <div className="log-view">
                    {filteredLogLines.length === 0 ? (
                      <div style={{ color: 'var(--text-muted)', padding: '1rem', fontSize: '0.8rem', textAlign: 'center' }}>
                        No matching log lines found.
                      </div>
                    ) : (
                      filteredLogLines.map((line) => (
                        <div 
                          key={line.lineNum} 
                          className={`log-line ${line.highlightClass}`}
                          onClick={() => {
                            if (line.anomaly) {
                              setActiveAnomalyLine(activeAnomalyLine === line.lineNum ? null : line.lineNum);
                            }
                          }}
                        >
                          <span className="log-num">{line.lineNum}</span>
                          <span className="log-text-content">{line.content}</span>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Highlight Tooltip */}
                  {selectedAnomaly && (
                    <div className="anomaly-tooltip">
                      <div className="anomaly-tooltip-title">
                        <AlertTriangle size={14} style={{ color: activeAnalysis.severity === 'critical' || activeAnalysis.severity === 'high' ? 'var(--sev-critical)' : 'var(--sev-medium)' }} />
                        <span>Log Line {selectedAnomaly.line_number} Highlight</span>
                      </div>
                      <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                        {selectedAnomaly.reason}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Right Grid: Diagnostics charts & playbooks */}
            <div className="results-right">
              {/* Incident Metrics & Charts */}
              <div className="card">
                <h3 className="card-title">
                  <Activity size={16} style={{ color: 'var(--accent-indigo)' }} />
                  Trace Metrics
                </h3>
                
                <div className="metric-summary-grid">
                  <div className="metric-card">
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Errors</span>
                    <div className="metric-val errors">{errors}</div>
                  </div>
                  <div className="metric-card">
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Warnings</span>
                    <div className="metric-val warnings">{warnings}</div>
                  </div>
                </div>

                {/* SVG Pie Chart representing warning/error breakdown */}
                {(errors > 0 || warnings > 0) ? (
                  <div className="chart-container">
                    <svg width="160" height="160" viewBox="0 0 160 160">
                      {/* Grey placeholder if empty */}
                      <circle cx="80" cy="80" r="50" fill="transparent" stroke="var(--bg-tertiary)" strokeWidth="15" />
                      
                      {/* Error Segment */}
                      {errors > 0 && (
                        <circle 
                          cx="80" 
                          cy="80" 
                          r={radius} 
                          fill="transparent" 
                          stroke="var(--sev-critical)" 
                          strokeWidth="15" 
                          strokeDasharray={circumference}
                          strokeDashoffset={strokeDashoffsetError}
                          transform="rotate(-90 80 80)"
                          style={{ transition: 'stroke-dashoffset 0.8s ease-in-out' }}
                        />
                      )}
                      
                      {/* Inner Labels */}
                      <text x="80" y="75" textAnchor="middle" fill="var(--text-primary)" fontSize="18" fontWeight="bold" fontFamily="var(--font-sans)">
                        {errorPercentage}%
                      </text>
                      <text x="80" y="95" textAnchor="middle" fill="var(--text-muted)" fontSize="9" fontWeight="500" letterSpacing="0.05em" textTransform="uppercase">
                        Fatal Anomalies
                      </text>
                    </svg>
                  </div>
                ) : (
                  <div style={{ height: '100px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                    No error signatures identified.
                  </div>
                )}
                
                <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', fontSize: '0.75rem', marginTop: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: 'var(--sev-critical)' }}></span>
                    <span>Errors: {errors}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: 'var(--sev-medium)' }}></span>
                    <span>Warnings: {warnings}</span>
                  </div>
                </div>
              </div>

              {/* Remediation Playbook Checklist */}
              <div className="card">
                <h3 className="card-title">
                  <Check size={16} style={{ color: 'var(--success)' }} />
                  Remediation Playbook
                </h3>
                
                <div className="remediation-list">
                  {activeAnalysis.remediation_steps.length === 0 ? (
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      No automated playbook steps identified.
                    </p>
                  ) : (
                    activeAnalysis.remediation_steps.map((step, idx) => {
                      const checkboxId = `${activeAnalysis.id}_${idx}`;
                      const isChecked = !!remediationChecked[checkboxId];
                      return (
                        <div key={idx} className={`remediation-item ${isChecked ? 'completed' : ''}`}>
                          <div className="remediation-header">
                            <input 
                              type="checkbox" 
                              className="remediation-checkbox"
                              checked={isChecked}
                              onChange={() => toggleRemediationStep(activeAnalysis.id, idx)}
                            />
                            <span className="remediation-text">{step.step}</span>
                          </div>

                          <div className="remediation-meta">
                            <span className={`effort-badge ${step.effort.toLowerCase()}`}>
                              {step.effort} effort
                            </span>
                          </div>

                          {step.cmd && (
                            <div className="codeblock-container">
                              <pre className="codeblock">{step.cmd}</pre>
                              <button 
                                className="copy-btn" 
                                onClick={() => copyToClipboard(step.cmd, idx)}
                              >
                                {copiedStepIndex === idx ? <Check size={12} /> : <Copy size={12} />}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
