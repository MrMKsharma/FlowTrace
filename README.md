# FlowTrace

A full-stack application that ingests SAP Order-to-Cash data from JSONL files, constructs an interactive graph visualization of business entities and their relationships, and enables natural language querying through an LLM-powered conversational interface.

## Features

- **Interactive Graph Visualization**: Force-directed network diagram showing 500+ nodes and 400+ edges representing SAP business entities
- **Natural Language Queries**: Ask questions in plain English about sales orders, deliveries, billing documents, and payments
- **Neighbor Highlighting**: Click any node to highlight its direct connections and dim unrelated elements
- **Real-time Data**: Powered by Google Gemini 2.5 Flash for intelligent query processing
- **SAP Order-to-Cash Process**: Visualizes the complete flow from Sales Order → Delivery → Billing → Payment

## Architecture Overview

FlowTrace consists of four main components:

### 1. Backend (Python + FastAPI)

The backend server handles data ingestion, graph construction, and API endpoints. It's built with FastAPI and provides:

- **Data Ingestion**: Automatically loads JSONL files from the `/data/` directory into a SQLite database on startup
  - Reads SAP Order-to-Cash data from subdirectories (e.g., `sales_order_headers/`, `billing_document_items/`)
  - Flattens nested JSON objects (e.g., `creationTime` → `creationTime_hours`, `creationTime_minutes`)
  - Loads 21,000+ rows across 19 SAP tables
- **Graph Construction**: Builds a NetworkX directed graph with 975 nodes and 1,606 edges representing SAP entities
- **REST API**: Exposes endpoints for graph data retrieval, neighbor queries, and natural language chat
- **LLM Integration**: Connects to Google Gemini 2.5 Flash API for query processing

Key modules:
- `data_loader.py`: JSONL ingestion with nested object flattening and SQLite database management
- `graph_builder.py`: NetworkX graph construction with SAP-specific foreign key relationships
- `guardrails.py`: Query relevance validation for SAP Order-to-Cash domain
- `sql_generator.py`: Natural language to SQL conversion with SAP schema
- `answer_generator.py`: SQL results to natural language conversion
- `llm_client.py`: Google Gemini API client using google-genai package
- `main.py`: FastAPI application and API endpoints

### 2. Frontend (React + Vite)

The frontend provides an interactive user interface with two main panels:

- **Graph Visualizer** (left panel): Interactive force-directed graph visualization using react-force-graph-2d
  - Color-coded nodes by SAP entity type (Sales Orders, Deliveries, Billing Documents, etc.)
  - Node sizes vary by importance (Business Partners are largest)
  - Subtle glow effects on all nodes for visual polish
  - Click nodes to highlight neighbors and dim unrelated elements
  - Hover to see primary IDs (salesOrder number, billingDocument number, etc.)
  - Sidebar shows node details and connection list
  - Legend displays all entity types with node/edge count
  - Visible edges (light gray, semi-transparent) showing clear connections

- **Chat Interface** (right panel): Conversational query interface
  - Natural language input for business questions
  - Clean, formatted responses without markdown artifacts
  - Scrollable message history
  - Real-time responses from Google Gemini 2.5 Flash
  - Guardrails reject off-topic queries

Key components:
- `GraphVisualizer.jsx`: Graph rendering, neighbor highlighting, and interaction
- `ChatInterface.jsx`: Chat UI and message handling
- `Layout.jsx`: Two-panel responsive layout

### 3. Graph (NetworkX)

The graph represents the SAP Order-to-Cash data structure:

- **Nodes** (975 total): Each row from the SAP database tables
  - Node ID format: `table_name:primary_key_value` (e.g., `sales_order_headers:740506`)
  - Attributes: All column values from the source row
  - Type attribute: Matches the source table name
  - **Entity Types**:
    - Sales Orders (sales_order_headers) - 100 nodes
    - Sales Order Items (sales_order_items) - 167 nodes
    - Deliveries (outbound_delivery_headers) - 86 nodes
    - Delivery Items (outbound_delivery_items) - 137 nodes
    - Billing Documents (billing_document_headers) - 163 nodes
    - Billing Items (billing_document_items) - 245 nodes
    - Business Partners (business_partners) - 8 nodes
    - Products (products) - 69 nodes

- **Edges** (1,606 total): Directed connections based on SAP foreign key relationships
  - Sales Order Items → Sales Order Headers
  - Sales Order Items → Products
  - Sales Order Headers → Business Partners
  - Delivery Items → Delivery Headers
  - Delivery Items → Sales Order Headers (reference)
  - Billing Items → Billing Headers
  - Billing Items → Delivery Headers (reference)
  - Billing Items → Products
  - Billing Headers → Business Partners

This structure enables efficient traversal and visualization of the complete SAP Order-to-Cash process flow.

### 4. LLM Components (Google Gemini 2.5 Flash)

The system uses Google Gemini 2.5 Flash (latest model) for three distinct purposes:

**Guardrails**: Validates query relevance before processing
- Checks if queries relate to sales orders, deliveries, billing documents, payments, business partners, or products in a SAP Order-to-Cash system
- Rejects off-topic queries to prevent misuse

**SQL Generator**: Converts natural language to SQL
- Receives SAP database schema and user query
- Generates valid SQLite queries
- Prevents hallucination by strictly adhering to provided schema
- Enhanced SQL extraction handles various LLM response formats

**Answer Generator**: Converts SQL results to natural language
- Receives original query and SQL results
- Generates clear, concise answers in plain text (no markdown formatting)
- No hallucination - answers based only on query results

## Why SQLite?

SQLite was chosen as the database for several reasons:

1. **Zero Configuration**: No separate database server required - the database is a single file
2. **Embedded**: Runs in-process with the Python application, simplifying deployment
3. **Sufficient Performance**: Handles 21,000+ rows across 19 SAP tables efficiently
4. **ACID Compliance**: Provides reliable transactions and foreign key support
5. **Portability**: The entire database is a single file that can be easily backed up or moved
6. **Development Speed**: Perfect for rapid prototyping and MVP development

For production systems with larger datasets or concurrent users, PostgreSQL or MySQL would be more appropriate.

## LLM Prompting Strategy

### SQL Generation Prompt

The SQL Generator uses a structured system prompt that:

- Clearly defines the role: "You are a SQLite analyst for a SAP Order-to-Cash ERP system"
- Provides the complete SAP database schema with all tables, columns, and foreign key relationships
- Sets strict rules:
  - Write valid SQLite SQL only
  - Return ONLY the SQL query, no explanation
  - Use JOINs across tables when needed
  - Never hallucinate column names — use only the schema provided
- Documents key SAP relationships (e.g., sales_order_items.salesOrder → sales_order_headers.salesOrder)

This approach ensures the LLM generates syntactically correct SQL that references only existing SAP tables and columns.

### Answer Generation Prompt

The Answer Generator uses a grounding-focused prompt that:

- Defines the role: "You are an ERP data analyst"
- Includes the user's original question for context
- Provides the complete SQL query results
- Instructs: "Provide a clear, concise natural language answer based only on this data"
- **Important**: Explicitly requests plain text formatting without markdown (no asterisks, bold, or italics)

This ensures answers are grounded in actual query results and formatted cleanly for display.

### Enhanced SQL Extraction

The system includes robust SQL extraction logic that:
- Removes markdown code blocks (```sql ... ```)
- Finds the first SQL keyword (SELECT, INSERT, etc.) and extracts from that point
- Handles cases where the LLM adds extra text before the SQL query
- Prevents syntax errors from malformed responses

### Why This Strategy Works

1. **Role Definition**: Clear role assignment helps the LLM adopt the appropriate persona and expertise
2. **Schema Inclusion**: Providing the full SAP schema prevents column/table name hallucination
3. **Strict Output Format**: Requesting "ONLY the SQL query" reduces parsing complexity
4. **Grounding**: Including actual results in the answer prompt ensures factual responses
5. **Format Control**: Explicit plain text instruction prevents markdown artifacts in responses
6. **Robust Extraction**: Handles various LLM response formats gracefully

## Guardrails Approach

The guardrails system protects against misuse by validating query relevance before processing.

### How It Works

1. User submits a natural language query
2. Before SQL generation, the query is sent to the LLM with this prompt:
   ```
   Is this question related to business data about sales orders, deliveries, 
   billing documents, payments, customers (business partners), or products in 
   a SAP Order-to-Cash system? Answer YES or NO only.
   ```
3. If the LLM responds "NO", the system returns:
   ```
   This system is designed to answer questions related to the provided dataset only.
   ```
4. If the LLM responds "YES", the query proceeds to SQL generation

### Purpose

- **Prevent Misuse**: Stops users from asking off-topic questions (e.g., "What's the weather?")
- **Resource Protection**: Avoids wasting API calls and compute on irrelevant queries
- **User Guidance**: Clearly communicates the system's intended purpose (SAP Order-to-Cash analysis)
- **Safety**: Prevents potential prompt injection or jailbreak attempts

### Trade-offs

- **False Positives**: Some legitimate queries might be rejected if phrased ambiguously
- **Latency**: Adds one additional LLM call before processing (~2-3 seconds)
- **Cost**: Increases API usage slightly

For this use case, the benefits outweigh the costs, ensuring the system stays focused on SAP Order-to-Cash data analysis.

## Local Setup Instructions

### Prerequisites

- Python 3.9 or higher
- Node.js 18 or higher
- npm or yarn package manager
- Google Gemini API key ([Get one here](https://makersuite.google.com/app/apikey))

### Backend Setup

1. Navigate to the backend directory:
   ```bash
   cd backend
   ```

2. Create a virtual environment (recommended):
   ```bash
   python -m venv venv
   source venv/bin/activate  # On Windows: venv\Scripts\activate
   ```

3. Install Python dependencies:
   ```bash
   pip install -r requirements.txt
   ```

4. Create a `.env` file in the `backend` directory:
   ```bash
   cp .env.example .env
   ```

5. Edit `.env` and add your Google Gemini API key:
   ```
   GEMINI_API_KEY=your_actual_api_key_here
   ```

6. Ensure the `/data/` directory exists in the workspace root with JSONL files:
   - The data should be organized in subdirectories (e.g., `sales_order_headers/`, `billing_document_items/`)
   - Each subdirectory contains one or more `.jsonl` files
   - The system will automatically load all JSONL files and create corresponding tables

7. Start the backend server:
   ```bash
   uvicorn main:app --port 8000 --reload
   ```
   
   Or simply:
   ```bash
   python main.py
   ```

   The backend will:
   - Load JSONL data into SQLite (21,000+ rows across 19 tables)
   - Flatten nested JSON objects automatically
   - Build the NetworkX graph (975 nodes, 1,606 edges)
   - Start the API server on `http://localhost:8000`

8. Verify the backend is running:
   ```bash
   curl http://localhost:8000/health
   ```
   
   Expected response:
   ```json
   {"status":"healthy","gemini_api_configured":true}
   ```

### Frontend Setup

1. Navigate to the frontend directory:
   ```bash
   cd frontend
   ```

2. Install Node.js dependencies:
   ```bash
   npm install
   ```

3. Create a `.env` file in the `frontend` directory:
   ```bash
   cp .env.example .env
   ```

4. Edit `.env` to set the API base URL (default is correct for local development):
   ```
   VITE_API_BASE_URL=http://localhost:8000
   ```

5. Start the development server:
   ```bash
   npm run dev
   ```

6. Open your browser and navigate to:
   ```
   http://localhost:5173
   ```

You should see:
- **Left panel**: Interactive graph visualization with 500 nodes and 441 edges
- **Right panel**: Chat interface for natural language queries
- **Legend**: Entity types with color coding and node/edge count

### Running Tests

**Backend Tests:**
```bash
cd backend
pytest
```

Note: Test files have been removed in the production version. For development, you can create test files following the pattern `test_*.py`.

**Frontend Tests:**
```bash
cd frontend
npm test
```

## Environment Variables

### Backend (.env)

| Variable | Required | Description | Example |
|----------|----------|-------------|---------|
| `GEMINI_API_KEY` | Yes | Google Gemini API key for LLM functionality | `AIzaSy...` |

### Frontend (.env)

| Variable | Required | Description | Example |
|----------|----------|-------------|---------|
| `VITE_API_BASE_URL` | Yes | Backend API base URL | `http://localhost:8000` |

## Usage Examples

Once both servers are running, you can:

1. **Explore the Graph**:
   - View the force-directed graph visualization with 500 nodes
   - See color-coded entity types in the legend (Sales Orders, Deliveries, Billing Documents, etc.)
   - Click any node to:
     - Highlight its direct neighbors
     - Dim unrelated nodes and edges
     - View node details in the sidebar
     - See connection count and neighbor list
   - Hover over nodes to see primary IDs (salesOrder numbers, billingDocument numbers, etc.)
   - Click background to reset highlighting

2. **Ask Natural Language Questions**:
   - "What is the total revenue?"
   - "How many sales orders are in the database?"
   - "How many business partners are there?"
   - "Show me unpaid invoices"
   - "Which products are associated with the highest number of billing documents?"
   - "List the first 3 products"
   - "Trace the full flow of billing document [ID]"
   - "Identify sales orders that have been delivered but not billed"

3. **Test Guardrails**:
   - Try asking an off-topic question like "What's the capital of France?"
   - The system will reject it with: "This system is designed to answer questions related to the provided dataset only."

4. **Visual Features**:
   - **Node glow effects**: Subtle halos around all nodes
   - **Neighbor highlighting**: Click a node to see its connections light up in bright white
   - **Connection details**: Sidebar shows how many neighbors and lists them by type
   - **Visible edges**: Light gray connections clearly show relationships
   - **Auto zoom-to-fit**: Graph automatically adjusts to show all nodes

## Project Structure

```
.
├── backend/
│   ├── main.py                 # FastAPI application
│   ├── data_loader.py          # JSONL ingestion with nested object flattening
│   ├── graph_builder.py        # Graph construction with SAP relationships
│   ├── guardrails.py           # Query validation for SAP domain
│   ├── sql_generator.py        # NL to SQL with enhanced extraction
│   ├── answer_generator.py     # SQL results to plain text NL
│   ├── llm_client.py           # Gemini 2.5 Flash API client
│   ├── requirements.txt        # Python dependencies
│   ├── .env.example            # Environment template
│   ├── .env                    # Environment variables (not in git)
│   ├── erp_data.db             # SQLite database (generated)
│   └── README.md               # Backend documentation
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── GraphVisualizer.jsx  # Graph with neighbor highlighting
│   │   │   ├── ChatInterface.jsx    # Chat UI with clean formatting
│   │   │   └── Layout.jsx           # Two-panel layout
│   │   ├── api/
│   │   │   └── config.js       # API configuration
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── package.json            # Node dependencies
│   ├── .env.example            # Environment template
│   ├── .env                    # Environment variables (not in git)
│   ├── vite.config.js          # Vite configuration
│   └── README.md               # Frontend documentation
├── data/
│   ├── sales_order_headers/    # Sales order JSONL files
│   ├── sales_order_items/      # Sales order item JSONL files
│   ├── outbound_delivery_headers/
│   ├── outbound_delivery_items/
│   ├── billing_document_headers/
│   ├── billing_document_items/
│   ├── business_partners/
│   ├── products/
│   └── ...                     # Other SAP tables (19 total)
├── .kiro/                      # Kiro AI configuration
├── erp_data.db                 # SQLite database (generated)
└── README.md                   # This file
```

## API Endpoints

### GET /
Health check endpoint
- Returns: `{"status":"ok","message":"FlowTrace API is running"}`

### GET /health
Detailed health check with API configuration status
- Returns: `{"status":"healthy","gemini_api_configured":true}`

### GET /api/graph
Get graph data with nodes and edges
- Query params: `entity_type` (optional) - filter by entity type (e.g., `sales_order_headers`)
- Returns: `{ nodes: [...], edges: [...] }`
- Default limit: 500 nodes when no filter applied
- Example: `GET /api/graph?entity_type=sales_order_headers`

### GET /api/graph/neighbors/:id
Get all nodes directly connected to the specified node
- Path param: `id` - node ID in format `table_name:pk_value` (e.g., `sales_order_headers:740506`)
- Returns: `{ neighbors: [...] }`
- Example: `GET /api/graph/neighbors/sales_order_headers:740506`

### POST /api/chat
Process natural language queries
- Body: `{ query: string, history: [...] }`
- Returns: `{ answer: string, rejected: boolean }`
- Example request:
  ```json
  {
    "query": "What is the total revenue?",
    "history": []
  }
  ```
- Example response:
  ```json
  {
    "answer": "The total revenue is 60,908.76.",
    "rejected": false
  }
  ```

## Troubleshooting

**Backend won't start:**
- Check that `GEMINI_API_KEY` is set in `backend/.env`
- Verify JSONL files exist in `/data/` subdirectories
- Check Python version: `python --version` (should be 3.9+)
- Check for port conflicts: `netstat -ano | findstr :8000` (Windows) or `lsof -i :8000` (Mac/Linux)

**Frontend can't connect to backend:**
- Verify backend is running on `http://localhost:8000`
- Check `VITE_API_BASE_URL` in `frontend/.env`
- Check browser console for CORS errors
- Test backend health: `curl http://localhost:8000/health`

**LLM queries fail:**
- Verify your Gemini API key is valid and active
- Check API quota limits at [Google AI Studio](https://makersuite.google.com/)
- Review backend logs for error details
- Ensure you're using the correct model (gemini-2.5-flash)

**Graph doesn't display:**
- Check browser console for errors
- Verify `/api/graph` endpoint returns data: `curl http://localhost:8000/api/graph`
- Check that nodes and edges are present in the response
- Try filtering by entity type: `/api/graph?entity_type=sales_order_headers`
- Clear browser cache and reload

**SQL syntax errors:**
- The system includes enhanced SQL extraction to handle various LLM response formats
- If errors persist, try rephrasing your query more simply
- Check backend logs to see the generated SQL

**Data not loading:**
- Verify JSONL files are in subdirectories under `/data/`
- Check file format: each line should be valid JSON
- Review backend startup logs for data ingestion errors
- Check that nested objects are being flattened correctly

## Technical Highlights

### Data Processing
- **JSONL Ingestion**: Reads SAP Order-to-Cash data from subdirectories
- **Nested Object Flattening**: Automatically flattens nested JSON (e.g., `creationTime.hours` → `creationTime_hours`)
- **Schema Inference**: Dynamically creates SQLite tables from pandas DataFrame dtypes
- **21,000+ Rows**: Loads data across 19 SAP tables efficiently

### Graph Visualization
- **975 Nodes, 1,606 Edges**: Represents complete SAP Order-to-Cash process
- **Neighbor Highlighting**: Click nodes to highlight connections and dim unrelated elements
- **Visual Polish**: Subtle glow effects, color-coded entities, visible edges
- **Interactive Legend**: Shows all entity types with node/edge count
- **Smart Layout**: Force-directed physics with optimized spacing (linkDistance: 60, chargeStrength: -120)

### LLM Integration
- **Google Gemini 2.5 Flash**: Latest model for fast, accurate responses
- **Enhanced SQL Extraction**: Handles various LLM response formats robustly
- **Plain Text Formatting**: Responses without markdown artifacts
- **Guardrails**: Domain-specific validation for SAP Order-to-Cash queries

### Performance
- **Server Startup**: ~2 seconds (data load + graph construction)
- **Query Response**: 1-2 seconds for simple queries, 2-4 seconds for complex
- **Graph API**: <500ms response time
- **Auto-reload**: Backend uses uvicorn --reload for development

## Author

**[Manish Sharma](https://www.linkedin.com/in/manishsharma31)**

## License

MIT License

Copyright (c) 2026 Manish Sharma

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.