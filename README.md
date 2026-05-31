# ⚡ SentryFlow — AI Incident Analysis Platform

SentryFlow is a modern, high-performance web platform designed to ingest raw software system traces, parse anomaly markers, and leverage AI to deliver instant incident summaries, root cause analyses (RCA), and step-by-step remediation playbooks.

It is built as a decoupled full-stack application using a **FastAPI backend** and a **Vite + React frontend**, wrapped in a sleek, glassmorphic dark-theme dashboard.

---

## 🚀 Features

- 📁 **Multi-Source Log Ingest**: Upload standard `.log`, `.txt`, `.json`, or `.csv` files via drag-and-drop, or directly paste terminal stack traces.
- 🧠 **Dual-Engine Analysis**:
  - **Gemini LLM (Default)**: Deep context diagnostics mapping multi-thread failures using `gemini-1.5-flash` with guaranteed structured JSON schema compliance.
  - **Local Heuristics (Smart Fallback)**: Runs out of the box without any setup. Deterministially identifies Java stack traces (OOM), PostgreSQL connection blocks, and gateway errors, mapping warning indices and anomaly markers locally.
- 💻 **High-Fidelity Log Explorer**: An interactive code-editor-style window highlighting warnings (yellow) and fatal errors (red). Click highlighted lines to display detailed tooltips with operational diagnostics.
- 📊 **SVG Donut Chart Metrics**: Live rendering of warning-to-error ratios and log type distributions (Database, App, Web, System) directly on the interface.
- 📋 **Interactive Playbooks**: Dynamic checklists of remediation tasks complete with copyable terminal commands, configuration overrides, and effort metrics.
- 🧪 **Pre-Baked Sandboxes**: Exposes sample crash scenarios for immediate testing:
  1. *PostgreSQL Connection Pool Exhaustion*
  2. *JVM OutOfMemoryError Heap Collapse*
  3. *Nginx 502 Bad Gateway Cascading Timeout*

---

## 🛠️ Tech Stack

### Backend
- **Core**: Python 3.11, FastAPI
- **Web Server**: Uvicorn
- **AI Diagnostics**: Google Generative AI (Gemini SDK)
- **Validation**: Pydantic v2
- **Persistence**: Flat-file JSON store (`history.json`)

### Frontend
- **Bundler**: Vite
- **Library**: React 19 (JavaScript)
- **Styling**: Vanilla CSS (Custom Glassmorphic design tokens)
- **Icons**: Lucide React

---

## 📦 Getting Started

### 1. Prerequisites
Ensure you have **Python 3.11+** installed.

---

### 2. Backend Setup
1. Open a terminal and navigate to the backend directory:
   ```bash
   cd C:\Proj
   ```
2. Create and activate a Python virtual environment:
   ```bash
   python -m venv backend/venv
   
   # On Windows (PowerShell)
   .\backend\venv\Scripts\Activate.ps1
   
   # On macOS/Linux
   source backend/venv/bin/activate
   ```
3. Install the dependencies:
   ```bash
   pip install -r backend/requirements.txt
   ```
4. *(Optional)* Add your Gemini credentials. Create a `.env` file inside the `backend/` directory:
   ```env
   GEMINI_API_KEY=your_actual_gemini_api_key_here
   ```
   *Note: If no key is provided, the backend automatically activates the heuristic-based log analyzer so the app is instantly usable.*
5. Run the server:
   ```bash
   python backend/main.py
   ```
   The backend server will start on **`http://localhost:8000`**.

---

### 3. Frontend Setup
1. Open a new terminal and navigate to the frontend directory:
   ```bash
   cd C:\Proj\frontend
   ```
2. Install npm packages:
   ```bash
   npm install
   ```
3. Run the development server:
   ```bash
   npm run dev
   ```
   The frontend application will start on **`http://localhost:5173`**.

---

## 📡 API Endpoints

- **`GET /api/status`**: Returns the active diagnostic provider status (Gemini vs Heuristic Fallback).
- **`GET /api/examples`**: Fetches the list of sandbox test incidents.
- **`GET /api/examples/{example_id}`**: Retrieves raw logs for the requested sandbox case.
- **`POST /api/analyze`**: Ingests `file` (UploadFile) or `raw_logs` (Form string) and responds with a structured analysis report.
- **`GET /api/history`**: Returns the list of previously analyzed logs (up to 50 items).
- **`GET /api/history/{analysis_id}`**: Retrieves full metrics and raw logs for a specific historical record.
- **`DELETE /api/history/{analysis_id}`**: Deletes an item from the history.

---

## 🎨 Design System & Customization

All styling variables are declared inside `frontend/src/index.css` under the `:root` scope. You can modify background gradients, glassmorphism blur intensity, and glowing borders by editing:
- `--bg-primary`: Outer slate canvas.
- `--bg-card`: Card backdrop filter settings.
- `--accent-violet` / `--accent-indigo`: Core gradient theme vectors.
- `--sev-critical` / `--sev-high` / `--sev-medium` / `--sev-low`: Hex values for severity alerts.
