# Project: ERP Graph Query System

## What This Is
A graph-based data modeling and query system built for a Dodge AI engineering assignment.
The dataset contains SAP-style ERP data: Orders, Deliveries, Invoices, Payments, Customers, Products.

## Stack
- Backend: FastAPI (Python)
- Database: SQLite (ingested from CSVs on startup)
- Graph: NetworkX for graph construction, served as JSON
- Frontend: React + Vite
- Graph Visualization: react-force-graph-2d
- LLM: Google Gemini API (free tier)
- Deploy: Backend on Render, Frontend on Vercel

## Key Constraints
- LLM responses must be grounded in actual SQL query results — never hallucinated
- System must reject off-topic queries with: "This system is designed to answer questions related to the provided dataset only."
- No authentication required
- Single-file frontend preferred (everything in one React app)

## Folder Structure
/backend
  main.py          # FastAPI app
  graph.py         # Graph construction logic
  db.py            # SQLite ingestion + query execution
  llm.py           # Gemini API calls + prompt logic
  guardrails.py    # Off-topic query detection
/frontend
  src/
    App.jsx
    components/
      GraphView.jsx
      ChatPanel.jsx
README.md