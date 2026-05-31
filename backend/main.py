import os
import json
import uuid
import re
from typing import List, Optional
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

# Initialize FastAPI
app = FastAPI(title="AI Incident Analysis API")

# Add CORS Middleware to allow React frontend (running on port 5173 or other)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, specify frontend URL
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# File to persist analysis history
HISTORY_FILE = os.path.join(os.path.dirname(__file__), "history.json")

# LLM setup
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
gemini_active = False

if GEMINI_API_KEY:
    try:
        import google.generativeai as genai
        genai.configure(api_key=GEMINI_API_KEY)
        gemini_active = True
        print("Gemini API configured successfully.")
    except Exception as e:
        print(f"Failed to initialize Gemini API: {e}. Falling back to rule-based parser.")

# Pydantic schemas
class RemediationStep(BaseModel):
    step: str
    cmd: str = ""
    effort: str  # low, medium, high

class Anomaly(BaseModel):
    line_number: int
    line_content: str
    reason: str

class Metrics(BaseModel):
    error_count: int
    warning_count: int
    log_type: str

class AnalysisResult(BaseModel):
    id: str
    filename: str
    timestamp: str
    summary: str
    severity: str  # low, medium, high, critical
    severity_justification: str
    root_cause: str
    remediation_steps: List[RemediationStep]
    anomalies: List[Anomaly]
    metrics: Metrics
    is_mock: bool = False

# Example logs that users can load instantly
EXAMPLE_INCIDENTS = {
    "db_exhaustion": {
        "title": "PostgreSQL Connection Pool Exhausted",
        "description": "API Gateway responding with 500 errors during peak traffic due to database exhaustion.",
        "log_type": "database",
        "logs": """2026-05-29T10:00:00.123Z INFO [api-gateway] Request received GET /api/v1/users/profile
2026-05-29T10:00:00.125Z DEBUG [user-service] Fetching profile for user_id=982347
2026-05-29T10:00:00.412Z INFO [api-gateway] Request received GET /api/v1/products/list
2026-05-29T10:00:01.002Z WARN [user-service] Database connection acquisition took 879ms (warning threshold: 500ms)
2026-05-29T10:00:02.155Z ERROR [user-service] Connection timeout: Could not acquire connection from database pool after 2000ms. Active connections: 50/50, Idle: 0.
2026-05-29T10:00:02.157Z ERROR [user-service] org.postgresql.util.PSQLException: FATAL: remaining connection slots are reserved for non-replication superuser connections
	at org.postgresql.core.v3.ConnectionFactoryImpl.openConnectionImpl(ConnectionFactoryImpl.java:313)
	at org.postgresql.core.ConnectionFactory.openConnection(ConnectionFactory.java:51)
	at org.postgresql.jdbc.PgConnection.<init>(PgConnection.java:240)
	at org.postgresql.Driver.makeConnection(Driver.java:478)
	at org.postgresql.Driver.connect(Driver.java:277)
	at com.zaxxer.hikari.util.DriverDataSource.getConnection(DriverDataSource.java:138)
	at com.zaxxer.hikari.pool.PoolBase.newConnection(PoolBase.java:364)
	at com.zaxxer.hikari.pool.PoolBase.newPoolEntry(PoolBase.java:206)
	at com.zaxxer.hikari.pool.HikariPool.createPoolEntry(HikariPool.java:476)
	at com.zaxxer.hikari.pool.HikariPool.checkFailFast(HikariPool.java:561)
2026-05-29T10:00:02.160Z WARN [api-gateway] Service user-service returned status code 500 Internal Server Error
2026-05-29T10:00:02.502Z ERROR [product-service] Database pool exhaustion suspected. Request failed.
2026-05-29T10:00:03.111Z FATAL [user-service] Health check failed. Database is unreachable."""
    },
    "jvm_oom": {
        "title": "Spring Boot JVM OutOfMemoryError",
        "description": "Application crash due to Java Heap memory leakage in report processing logic.",
        "log_type": "application",
        "logs": """2026-05-29T11:45:00.001Z INFO [main] Starting ReportGeneratorApplication using Java 17.0.5
2026-05-29T11:45:30.412Z INFO [pool-1-thread-2] Processing report ID 40562 (Size: 1.2 GB XML raw payload)
2026-05-29T11:46:12.890Z DEBUG [pool-1-thread-2] Parsing XML elements into memory objects
2026-05-29T11:47:05.112Z WARN [GC-Daemon] GC (Allocation Failure) PSYoungGen: 524288K->524200K(611840K), 1.4502120 secs
2026-05-29T11:47:45.311Z WARN [GC-Daemon] GC (Monitor Overhead) Heap is 98.4% full. Spent 98% of last 2 minutes performing GC.
2026-05-29T11:47:50.002Z FATAL [pool-1-thread-2] Uncaught exception in thread pool-1-thread-2
java.lang.OutOfMemoryError: Java heap space
	at java.base/java.util.Arrays.copyOf(Arrays.java:3537)
	at java.base/java.io.ByteArrayOutputStream.ensureCapacity(ByteArrayOutputStream.java:100)
	at java.base/java.io.ByteArrayOutputStream.write(ByteArrayOutputStream.java:153)
	at com.fasterxml.jackson.core.json.UTF8JsonGenerator.writeString(UTF8JsonGenerator.java:515)
	at com.fasterxml.jackson.databind.ser.std.StringSerializer.serialize(StringSerializer.java:41)
	at com.fasterxml.jackson.databind.ser.BeanPropertyWriter.serializeAsField(BeanPropertyWriter.java:728)
	at com.fasterxml.jackson.databind.ser.std.BeanSerializerBase.serializeFields(BeanSerializerBase.java:774)
2026-05-29T11:47:50.005Z INFO [main] Container report-generator received SIGTERM. Initiating shutdown sequence."""
    },
    "nginx_timeout": {
        "title": "Nginx 502 Bad Gateway Cascading Failure",
        "description": "Gateway timeout during a network partition or backend lockup, causing incoming requests to drop.",
        "log_type": "web",
        "logs": """2026-05-29T12:30:10.010Z [notice] 14#14: *5623 client 192.168.1.50 closed keepalive connection
2026-05-29T12:30:15.550Z [error] 14#14: *5624 upstream timed out (110: Connection timed out) while reading response header from upstream, client: 192.168.1.102, server: api.production.internal, request: "POST /v1/checkout HTTP/2.0", upstream: "http://10.0.4.15:8080/v1/checkout", host: "api.production.internal"
2026-05-29T12:30:15.551Z [info] 14#14: *5624 client sent bad or expired SSL session ID
2026-05-29T12:30:17.100Z [error] 14#14: *5625 no live upstreams while connecting to upstream, client: 192.168.1.103, server: api.production.internal, request: "GET /v1/cart HTTP/2.0", upstream: "http://backend_nodes/v1/cart", host: "api.production.internal"
2026-05-29T12:30:18.232Z [warn] 14#14: *5626 upstream server temporarily disabled: 10.0.4.15:8080 while connecting to upstream
2026-05-29T12:30:20.001Z [error] 14#14: *5627 upstream timed out (110: Connection timed out) while connecting to upstream, client: 192.168.1.105, server: api.production.internal, request: "POST /v1/checkout HTTP/2.0", upstream: "http://10.0.4.16:8080/v1/checkout", host: "api.production.internal"
2026-05-29T12:30:21.050Z [error] 14#14: *5628 no live upstreams while connecting to upstream, client: 192.168.1.108, server: api.production.internal, request: "GET /v1/items HTTP/2.0", upstream: "http://backend_nodes/v1/items", host: "api.production.internal" """
    }
}

# Load history on startup
def load_history() -> List[dict]:
    if os.path.exists(HISTORY_FILE):
        try:
            with open(HISTORY_FILE, "r") as f:
                return json.load(f)
        except Exception as e:
            print(f"Error reading history file: {e}")
    return []

# Save history utility
def save_history(history: List[dict]):
    try:
        with open(HISTORY_FILE, "w") as f:
            json.dump(history, f, indent=2)
    except Exception as e:
        print(f"Error saving history file: {e}")

# Helper to run local heuristic rule-based analysis
def perform_heuristic_analysis(log_content: str, filename: str) -> dict:
    # Basic metric counts
    lines = log_content.splitlines()
    error_count = 0
    warning_count = 0
    anomalies = []
    
    # Simple regexes to detect errors and warnings
    err_pattern = re.compile(r'(error|fatal|exception|severe|critical|uncaught|fail)', re.IGNORECASE)
    warn_pattern = re.compile(r'(warn|warning)', re.IGNORECASE)
    
    for idx, line in enumerate(lines, 1):
        if err_pattern.search(line):
            error_count += 1
            # Add anomaly
            reason = "Flagged as an ERROR or CRITICAL system notification."
            if "PSQLException" in line or "remaining connection slots" in line:
                reason = "Database connection pool exhaustion detected."
            elif "OutOfMemoryError" in line:
                reason = "JVM run-out-of-memory exception. JVM crashed immediately after this."
            elif "timed out" in line:
                reason = "Upstream request processing connection timeout."
                
            anomalies.append({
                "line_number": idx,
                "line_content": line,
                "reason": reason
            })
        elif warn_pattern.search(line):
            warning_count += 1
            if len(anomalies) < 15:  # Cap list to keep it readable
                reason = "Warning condition detected that might precede critical failures."
                if "connection acquisition took" in line:
                    reason = "Database acquisition latency exceeded SLA thresholds."
                elif "GC" in line or "Heap" in line:
                    reason = "GC cleanup cycle is consuming excessive CPU/memory."
                
                anomalies.append({
                    "line_number": idx,
                    "line_content": line,
                    "reason": reason
                })

    # Detect incident type from logs to provide high-fidelity tailored mock responses
    # Check for DB Exhaustion sample
    if "Hikari" in log_content or "postgresql" in log_content or "remaining connection slots" in log_content:
        log_type = "database"
        severity = "critical"
        summary = "HikariCP database connection pool exhausted, causing multiple downstream services to fail API calls."
        severity_justification = "All incoming user profile and product queries are returning 500 errors. Database connectivity is completely blocked for application threads."
        root_cause = "Under high concurrent traffic, the `user-service` database connection pool reached its capacity of 50 connections. Threads began waiting up to 2000ms before timing out. The database server also reached its maximum configured connections, throwing `remaining connection slots are reserved` to PostgreSQL superusers."
        remediation_steps = [
            {"step": "Temporarily scale down consumer replica threads or drop active idle sessions.", "cmd": "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE state = 'idle';", "effort": "low"},
            {"step": "Increase HikariCP pool size config in `user-service` from 50 to 100.", "cmd": "# application.properties\nspring.datasource.hikari.maximum-pool-size=100", "effort": "medium"},
            {"step": "Optimize long-running transactional SQL queries currently holding connections open.", "cmd": "EXPLAIN ANALYZE SELECT * FROM users WHERE status = 'active';", "effort": "high"}
        ]
    
    # Check for JVM OOM sample
    elif "OutOfMemoryError" in log_content or "Java heap space" in log_content or "GC (Allocation Failure)" in log_content:
        log_type = "application"
        severity = "critical"
        summary = "JVM crashed due to java.lang.OutOfMemoryError (Java heap space) triggered during report processing."
        severity_justification = "The JVM container was terminated by SIGTERM (OutOfMemoryException), causing 100% service interruption of the Report Generator service."
        root_cause = "Processing a large report ID 40562 (containing 1.2 GB XML raw payload) loaded all XML elements into memory at once during parsing. This overwhelmed the young generation heap space, resulting in continuous Garbage Collection (98% CPU time spent in GC) before crashing the application thread pool."
        remediation_steps = [
            {"step": "Restart report-generator service to restore baseline operations.", "cmd": "kubectl rollout restart deployment/report-generator-service", "effort": "low"},
            {"step": "Increase JVM max heap space allocation (-Xmx) from current values.", "cmd": "java -Xms1024m -Xmx4096m -jar app.jar", "effort": "low"},
            {"step": "Refactor XML parsing from in-memory Jackson DOM serialization to streaming parser (StAX / SAX).", "cmd": "// Use XMLStreamReader instead of parsing whole byte arrays into memory\nXMLInputFactory f = XMLInputFactory.newInstance();", "effort": "high"}
        ]

    # Check for Nginx timeout sample
    elif "upstream timed out" in log_content or "no live upstreams" in log_content:
        log_type = "web"
        severity = "high"
        summary = "Nginx gateway returning 502 Bad Gateway due to upstream connection timeouts."
        severity_justification = "Critical operations like checkout requests (POST /v1/checkout) are timing out, preventing users from checking out products. Lowers customer success metric significantly."
        root_cause = "Nginx experienced upstream connection timeouts (110: Connection timed out) when communicating with backend service on 10.0.4.15:8080. As a result, Nginx marked that node as disabled. With subsequent failures on 10.0.4.16:8080, Nginx ran out of live upstream servers and served 502/504 pages."
        remediation_steps = [
            {"step": "Perform network ping check from Nginx container to upstream server nodes.", "cmd": "ping 10.0.4.15", "effort": "low"},
            {"step": "Increase Nginx proxy_read_timeout and proxy_connect_timeout configurations.", "cmd": "# /etc/nginx/nginx.conf\nproxy_read_timeout 60s;\nproxy_connect_timeout 30s;", "effort": "medium"},
            {"step": "Check health and capacity limits of the upstream checkout microservice containers.", "cmd": "kubectl logs -l app=checkout-service --tail=100", "effort": "medium"}
        ]
        
    # General Generic Logs fallback
    else:
        log_type = "unknown"
        severity = "medium" if error_count > 0 else ("low" if warning_count > 0 else "low")
        if error_count > 5:
            severity = "high"
        
        summary = f"Log file analysis completed. Identified {error_count} errors and {warning_count} warnings."
        severity_justification = f"Analysis identified {error_count} severe errors that require operations review. No JVM crashes or database pool lockouts detected."
        root_cause = "Repetitive warnings or isolated exceptions occurring during normal operating window. Likely caused by network jitter or transient service unreachability."
        remediation_steps = [
            {"step": "Review the flagged logs under the 'Log Explorer' section of this dashboard.", "cmd": "", "effort": "low"},
            {"step": "Check external dashboard metrics for corresponding traffic spikes or CPU saturation.", "cmd": "top -b -n 1 | head -n 20", "effort": "low"}
        ]
        
    return {
        "id": str(uuid.uuid4()),
        "filename": filename,
        "timestamp": "2026-05-29T00:30:00Z",  # Mocked baseline time
        "summary": summary,
        "severity": severity,
        "severity_justification": severity_justification,
        "root_cause": root_cause,
        "remediation_steps": remediation_steps,
        "anomalies": anomalies[:20],  # Limit to top 20
        "metrics": {
            "error_count": error_count,
            "warning_count": warning_count,
            "log_type": log_type
        },
        "is_mock": True
    }

# LLM Gemini analysis logic
def perform_gemini_analysis(log_content: str, filename: str) -> dict:
    if not gemini_active:
        raise Exception("Gemini client not initialized")
        
    # Construct schema constraints in prompt
    system_prompt = (
        "You are an expert site reliability engineer (SRE) and log analyst. Analyze the following log contents and return a detailed report in structured JSON format.\n"
        "The response MUST be a JSON object matching this schema:\n"
        "{\n"
        '  "summary": "Brief summary of the incident",\n'
        '  "severity": "low" | "medium" | "high" | "critical",\n'
        '  "severity_justification": "Why this severity was chosen",\n'
        '  "root_cause": "Detailed description of the root cause, what triggered it, and the cascading impact.",\n'
        '  "remediation_steps": [\n'
        "    {\n"
        '      "step": "Clear title of the step",\n'
        '      "cmd": "Optional shell command, code snippet, or config file content to execute to remediate. Leave empty string if not applicable",\n'
        '      "effort": "low" | "medium" | "high"\n'
        "    }\n"
        "  ],\n"
        '  "anomalies": [\n'
        "    {\n"
        '      "line_number": 12, \n'
        '      "line_content": "The actual log line content",\n'
        '      "reason": "Why this line is an anomaly or related to the incident"\n'
        "    }\n"
        "  ],\n"
        '  "metrics": {\n'
        '    "error_count": 5,\n'
        '    "warning_count": 10,\n'
        '    "log_type": "database" | "web" | "application" | "system" | "unknown"\n'
        "  }\n"
        "}\n\n"
        "Be extremely technical and actionable. If any stack traces exist in the log, capture the line number and detail the exceptions in the root_cause and anomalies sections. Make sure line_number matches the 1-indexed line index of that line in the provided log content."
    )
    
    # Truncate logs if extremely long to avoid token limits
    truncated_log = log_content
    max_lines = 1000
    log_lines = log_content.splitlines()
    if len(log_lines) > max_lines:
        truncated_log = "\n".join(log_lines[:max_lines]) + "\n... [TRUNCATED DUE TO SIZE] ..."
        
    prompt = f"LOG FILENAME: {filename}\n\nLOG CONTENTS:\n{truncated_log}"
    
    model = genai.GenerativeModel(
        model_name='gemini-1.5-flash',
        system_instruction=system_prompt
    )
    
    response = model.generate_content(
        prompt,
        generation_config={"response_mime_type": "application/json"}
    )
    
    # Parse the JSON response
    result_data = json.loads(response.text)
    
    # Build complete response object
    return {
        "id": str(uuid.uuid4()),
        "filename": filename,
        "timestamp": "2026-05-29T00:30:00Z",
        "summary": result_data.get("summary", "Incident analyzed by AI."),
        "severity": result_data.get("severity", "medium").lower(),
        "severity_justification": result_data.get("severity_justification", ""),
        "root_cause": result_data.get("root_cause", ""),
        "remediation_steps": result_data.get("remediation_steps", []),
        "anomalies": result_data.get("anomalies", []),
        "metrics": result_data.get("metrics", {"error_count": 0, "warning_count": 0, "log_type": "unknown"}),
        "is_mock": False
    }

# Routes

@app.get("/api/examples")
async def get_examples():
    """Return pre-baked example incidents for testing."""
    return [
        {"id": key, "title": val["title"], "description": val["description"], "log_type": val["log_type"]}
        for key, val in EXAMPLE_INCIDENTS.items()
    ]

@app.get("/api/examples/{example_id}")
async def get_example_detail(example_id: str):
    """Get the raw log text for a pre-baked example incident."""
    if example_id not in EXAMPLE_INCIDENTS:
        raise HTTPException(status_code=404, detail="Example not found")
    return EXAMPLE_INCIDENTS[example_id]

@app.get("/api/history")
async def get_history():
    """Return list of past analysis records."""
    return load_history()

@app.post("/api/analyze", response_model=AnalysisResult)
async def analyze_log(
    file: Optional[UploadFile] = File(None),
    raw_logs: Optional[str] = Form(None),
    filename: Optional[str] = Form("paste-input.log")
):
    """
    Accepts log content (uploaded file or raw text input) and returns structured analysis.
    """
    content = ""
    target_filename = filename

    if file:
        target_filename = file.filename
        try:
            byte_content = await file.read()
            content = byte_content.decode("utf-8", errors="ignore")
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Failed to read file: {e}")
    elif raw_logs:
        content = raw_logs
    else:
        raise HTTPException(status_code=400, detail="Either file upload or raw_logs is required.")

    if not content.strip():
        raise HTTPException(status_code=400, detail="Log content is empty.")

    # Execute analysis
    analysis = None
    if gemini_active:
        try:
            analysis = perform_gemini_analysis(content, target_filename)
        except Exception as e:
            print(f"Gemini analysis failed: {e}. Falling back to heuristic engine.")
            analysis = perform_heuristic_analysis(content, target_filename)
    else:
        analysis = perform_heuristic_analysis(content, target_filename)

    # Save to history
    history = load_history()
    
    # Store the actual raw log text as well in the database record (optional, lets store it to display)
    # We will strip the logs before saving to history to prevent history.json from becoming massive,
    # or save up to 200 lines. Let's save a summary or full logs if we want to display it.
    history_record = {
        **analysis,
        "raw_logs": content if len(content) < 50000 else content[:50000] + "\n... [TRUNCATED] ..."
    }
    
    # Add to start of list
    history.insert(0, history_record)
    # Cap history at 50 records
    save_history(history[:50])

    return analysis

@app.get("/api/history/{analysis_id}")
async def get_history_detail(analysis_id: str):
    """Get the full detail of a historical analysis, including raw logs."""
    history = load_history()
    for item in history:
        if item.get("id") == analysis_id:
            return item
    raise HTTPException(status_code=404, detail="Analysis record not found.")

@app.delete("/api/history/{analysis_id}")
async def delete_history_item(analysis_id: str):
    """Delete an item from history."""
    history = load_history()
    new_history = [item for item in history if item.get("id") != analysis_id]
    save_history(new_history)
    return {"status": "success"}

@app.get("/api/status")
async def get_status():
    """Check backend configuration status."""
    return {
        "gemini_active": gemini_active,
        "provider": "Gemini LLM (Active)" if gemini_active else "Rule-based Fallback Parser"
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
