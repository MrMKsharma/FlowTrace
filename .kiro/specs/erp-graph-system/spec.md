# Spec: ERP Graph Query System

## Overview
Build a full-stack application that ingests an ERP dataset (CSV files), 
constructs a graph of interconnected business entities, visualizes it, 
and allows natural language querying via an LLM-powered chat interface.

---

## Requirements

### REQ-1: Data Ingestion
- On backend startup, read all CSV files from `/data/` directory
- Load into SQLite tables: orders, deliveries, invoices, payments, customers, products
- Infer and preserve foreign key relationships between tables
- Log row counts per table on startup

### REQ-2: Graph Construction
- Build a NetworkX directed graph from the SQLite data
- Nodes = individual entity rows, typed by table name (e.g. type: "Order")
- Node attributes = all columns from that row
- Edges = foreign key relationships between rows
  - Order → OrderItem (via order_id)
  - OrderItem → Product (via product_id)  
  - Order → Customer (via customer_id)
  - Delivery → Order (via order_id)
  - Invoice → Order (via order_id)
  - Payment → Invoice (via invoice_id)
- Expose GET /api/graph endpoint returning { nodes: [...], edges: [...] }
- Limit initial response to 500 nodes for performance; support ?entity_type= filter

### REQ-3: Graph Visualization
- React frontend with a left panel (graph) and right panel (chat)
- Use react-force-graph-2d to render the graph
- Nodes colored by entity type (each type = distinct color)
- Click a node → show sidebar with all node metadata
- Support expand: clicking a node loads its connected neighbors via GET /api/graph/neighbors/:id

### REQ-4: Conversational Query Interface
- Chat panel on the right side of the screen
- User types a natural language question
- Frontend POSTs to /api/chat with { query: string, history: [...] }
- Backend flow:
  1. Guardrail check (see REQ-5)
  2. Send schema + user query to Gemini → get SQL
  3. Execute SQL on SQLite
  4. Send SQL results + original query to Gemini → get natural language answer
  5. Return answer to frontend
- Display chat messages in a scrollable thread

### REQ-5: Guardrails
- Before generating SQL, send query to Gemini with this prompt:
  "Is this question related to business data about orders, deliveries, invoices, 
   payments, customers, or products? Answer YES or NO only."
- If NO → return "This system is designed to answer questions related to the provided dataset only."
- If YES → proceed with SQL generation

### REQ-6: LLM Prompting Strategy
- SQL generation system prompt:
```
  You are a SQLite analyst for an ERP system.
  Schema: {schema}
  Rules:
  - Write valid SQLite SQL only
  - Return ONLY the SQL query, no explanation
  - Use JOINs across tables when needed
  - Never hallucinate column names — use only the schema provided
```
- Answer generation prompt:
```
  You are an ERP data analyst. The user asked: "{query}"
  The SQL query returned these results: {results}
  Provide a clear, concise natural language answer based only on this data.
```

### REQ-7: Example Queries (must work)
- "Which products are associated with the highest number of billing documents?"
- "Trace the full flow of billing document [ID]"  
- "Identify sales orders that have been delivered but not billed"

### REQ-8: README
Create README.md covering:
- Architecture overview
- Why SQLite (simplicity, zero-setup, good enough for this dataset size)
- LLM prompting strategy explanation
- Guardrails approach
- How to run locally (setup steps)
- Environment variables needed

---

## Out of Scope
- Authentication
- Real-time updates
- Multi-user sessions
- Production-grade error handling beyond basic try/catch