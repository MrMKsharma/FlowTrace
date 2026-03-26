# Design Document: ERP Graph Query System

## Overview

The ERP Graph Query System is a full-stack application that transforms CSV-based ERP data into an interactive, queryable graph visualization with natural language interface capabilities. The system consists of three primary layers:

1. **Data Layer**: SQLite database populated from CSV files on startup, serving as the source of truth
2. **Graph Layer**: NetworkX-based graph representation enabling relationship traversal and visualization
3. **Interface Layer**: React frontend with dual-panel layout (graph visualization + chat interface)

The system leverages Google Gemini LLM for natural language query processing, with strict guardrails to ensure queries remain relevant to the ERP dataset. All LLM responses are grounded in actual SQL query results, preventing hallucination.

**Key Design Principles**:
- **Simplicity**: SQLite for zero-configuration data storage
- **Grounding**: All answers derived from actual database queries
- **Separation of Concerns**: Clear boundaries between data ingestion, graph construction, visualization, and query processing
- **Progressive Loading**: Initial graph limited to 500 nodes with on-demand neighbor expansion

## Architecture

### System Components

```
┌─────────────────────────────────────────────────────────────┐
│                        Frontend (React)                      │
│  ┌──────────────────────┐  ┌──────────────────────────────┐ │
│  │  Graph Visualizer    │  │    Chat Interface            │ │
│  │  (react-force-       │  │    - Query input             │ │
│  │   graph-2d)          │  │    - Message thread          │ │
│  │  - Node rendering    │  │    - Conversation history    │ │
│  │  - Click handlers    │  │                              │ │
│  │  - Neighbor expand   │  │                              │ │
│  └──────────────────────┘  └──────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
                              │
                              │ HTTP/REST
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                    Backend (FastAPI)                         │
│  ┌──────────────────────────────────────────────────────┐   │
│  │              API Endpoints                           │   │
│  │  - GET /api/graph                                    │   │
│  │  - GET /api/graph/neighbors/:id                      │   │
│  │  - POST /api/chat                                    │   │
│  └──────────────────────────────────────────────────────┘   │
│                              │                               │
│  ┌──────────────────────────┼────────────────────────────┐  │
│  │                          │                            │  │
│  │  ┌───────────────────┐   │   ┌──────────────────┐    │  │
│  │  │  Graph Manager    │   │   │  Query Processor │    │  │
│  │  │  - NetworkX graph │   │   │  - Guardrail     │    │  │
│  │  │  - Node/edge ops  │   │   │  - SQL Generator │    │  │
│  │  │  - Filtering      │   │   │  - Answer Gen    │    │  │
│  │  └───────────────────┘   │   └──────────────────┘    │  │
│  │                          │                            │  │
│  └──────────────────────────┼────────────────────────────┘  │
│                              │                               │
│  ┌──────────────────────────▼────────────────────────────┐  │
│  │              Data Ingestion Module                    │  │
│  │  - CSV reader                                         │  │
│  │  - SQLite loader                                      │  │
│  │  - Schema inference                                   │  │
│  └───────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
                    ┌──────────────────┐
                    │  SQLite Database │
                    │  - orders        │
                    │  - deliveries    │
                    │  - invoices      │
                    │  - payments      │
                    │  - customers     │
                    │  - products      │
                    └──────────────────┘
                              │
                              │ External API
                              ▼
                    ┌──────────────────┐
                    │  Google Gemini   │
                    │  LLM API         │
                    └──────────────────┘
```

### Component Interactions

**Startup Flow**:
1. Backend starts → Data Ingestion Module reads CSV files from `/data/`
2. Data Ingestion Module loads data into SQLite tables
3. Graph Manager constructs NetworkX graph from SQLite data
4. Backend becomes ready to accept API requests

**Graph Visualization Flow**:
1. Frontend loads → Requests initial graph via GET `/api/graph`
2. Backend returns up to 500 nodes with edges
3. Frontend renders graph using react-force-graph-2d
4. User clicks node → Frontend requests neighbors via GET `/api/graph/neighbors/:id`
5. Backend returns connected nodes → Frontend updates visualization

**Query Processing Flow**:
1. User submits natural language query in Chat Interface
2. Frontend POSTs to `/api/chat` with query and conversation history
3. Backend Query Processor executes:
   - **Step 1**: Guardrail validation (LLM checks relevance)
   - **Step 2**: If relevant, SQL Generator (LLM) converts query to SQL
   - **Step 3**: Execute SQL on SQLite database
   - **Step 4**: Answer Generator (LLM) converts results to natural language
   - **Step 5**: Return answer to Frontend
4. Frontend displays answer in chat thread

## Components and Interfaces

### Backend Components

#### 1. Data Ingestion Module

**Responsibilities**:
- Read CSV files from `/data/` directory on startup
- Create SQLite tables with appropriate schemas
- Load CSV data into SQLite
- Log row counts for verification

**Interface**:
```python
class DataIngestionService:
    def __init__(self, data_dir: str, db_path: str):
        """Initialize with data directory and database path"""
        
    def ingest_all(self) -> Dict[str, int]:
        """
        Read all CSV files and load into SQLite.
        Returns: Dictionary mapping table names to row counts
        """
        
    def _infer_schema(self, csv_path: str) -> List[Tuple[str, str]]:
        """Infer column names and types from CSV"""
        
    def _create_table(self, table_name: str, schema: List[Tuple[str, str]]):
        """Create SQLite table with given schema"""
        
    def _load_csv_to_table(self, csv_path: str, table_name: str) -> int:
        """Load CSV data into table, return row count"""
```

**CSV to Table Mapping**:
- `orders.csv` → `orders` table
- `deliveries.csv` → `deliveries` table
- `invoices.csv` → `invoices` table
- `payments.csv` → `payments` table
- `customers.csv` → `customers` table
- `products.csv` → `products` table

#### 2. Graph Manager

**Responsibilities**:
- Construct NetworkX directed graph from SQLite data
- Maintain node and edge collections
- Provide graph query operations (filtering, neighbor lookup)
- Serialize graph data for API responses

**Interface**:
```python
class GraphManager:
    def __init__(self, db_path: str):
        """Initialize with database connection"""
        
    def build_graph(self) -> None:
        """
        Construct NetworkX graph from all SQLite tables.
        Creates nodes for each row, edges for foreign key relationships.
        """
        
    def get_graph_data(self, limit: int = 500, entity_type: Optional[str] = None) -> Dict:
        """
        Return graph data as JSON-serializable dict.
        Args:
            limit: Maximum number of nodes to return
            entity_type: Filter nodes by type (e.g., "Order")
        Returns: {"nodes": [...], "edges": [...]}
        """
        
    def get_neighbors(self, node_id: str) -> Dict:
        """
        Return all nodes directly connected to the given node.
        Returns: {"nodes": [...], "edges": [...]}
        """
        
    def _create_node(self, entity_type: str, row: Dict) -> str:
        """Create graph node from database row, return node ID"""
        
    def _create_edges_for_entity(self, entity_type: str, entity_id: str, row: Dict):
        """Create edges based on foreign key relationships"""
```

**Foreign Key Relationships** (edges):
- `Order.order_id` → `OrderItem.order_id`
- `OrderItem.product_id` → `Product.product_id`
- `Order.customer_id` → `Customer.customer_id`
- `Delivery.order_id` → `Order.order_id`
- `Invoice.order_id` → `Order.order_id`
- `Payment.invoice_id` → `Invoice.invoice_id`

#### 3. Query Processor

**Responsibilities**:
- Validate query relevance (guardrail)
- Generate SQL from natural language
- Execute SQL queries
- Generate natural language answers from results

**Interface**:
```python
class QueryProcessor:
    def __init__(self, db_path: str, gemini_api_key: str):
        """Initialize with database and LLM API credentials"""
        
    async def process_query(self, query: str, history: List[Dict]) -> Dict:
        """
        Process natural language query through full pipeline.
        Args:
            query: User's natural language question
            history: Previous conversation messages
        Returns: {"answer": str, "sql": str, "rejected": bool}
        """
        
    async def _check_guardrail(self, query: str) -> bool:
        """
        Validate query relevance using LLM.
        Returns: True if relevant, False if off-topic
        """
        
    async def _generate_sql(self, query: str, schema: str) -> str:
        """
        Convert natural language query to SQL using LLM.
        Returns: SQL query string
        """
        
    def _execute_sql(self, sql: str) -> List[Dict]:
        """
        Execute SQL query on SQLite database.
        Returns: Query results as list of dictionaries
        """
        
    async def _generate_answer(self, query: str, results: List[Dict]) -> str:
        """
        Convert SQL results to natural language answer using LLM.
        Returns: Natural language answer string
        """
        
    def _get_schema(self) -> str:
        """
        Retrieve complete database schema.
        Returns: Schema as formatted string
        """
```

**LLM Prompts**:

*Guardrail Prompt*:
```
Is this question related to business data about orders, deliveries, invoices, 
payments, customers, or products? Answer YES or NO only.

Question: {user_query}
```

*SQL Generation Prompt*:
```
You are a SQLite analyst for an ERP system.
Schema: {schema}
Rules:
- Write valid SQLite SQL only
- Return ONLY the SQL query, no explanation
- Use JOINs across tables when needed
- Never hallucinate column names — use only the schema provided

User question: {user_query}
```

*Answer Generation Prompt*:
```
You are an ERP data analyst. The user asked: "{query}"
The SQL query returned these results: {results}
Provide a clear, concise natural language answer based only on this data.
```

#### 4. API Endpoints

**GET /api/graph**

Query Parameters:
- `limit` (optional, default=500): Maximum nodes to return
- `entity_type` (optional): Filter by entity type

Response:
```json
{
  "nodes": [
    {
      "id": "order_123",
      "type": "Order",
      "attributes": {
        "order_id": 123,
        "customer_id": 456,
        "order_date": "2024-01-15",
        "total_amount": 1500.00
      }
    }
  ],
  "edges": [
    {
      "source": "order_123",
      "target": "customer_456",
      "relationship": "belongs_to"
    }
  ]
}
```

**GET /api/graph/neighbors/:id**

Path Parameters:
- `id`: Node ID

Response: Same structure as `/api/graph`, containing only the specified node and its direct neighbors

**POST /api/chat**

Request Body:
```json
{
  "query": "Which products have the highest sales?",
  "history": [
    {"role": "user", "content": "Previous question"},
    {"role": "assistant", "content": "Previous answer"}
  ]
}
```

Response:
```json
{
  "answer": "Based on the data, Product A has the highest sales with 1,234 units sold.",
  "sql": "SELECT product_name, SUM(quantity) as total FROM ...",
  "rejected": false
}
```

Or if rejected:
```json
{
  "answer": "This system is designed to answer questions related to the provided dataset only.",
  "rejected": true
}
```

### Frontend Components

#### 1. Graph Visualizer Component

**Responsibilities**:
- Render interactive graph using react-force-graph-2d
- Handle node click events
- Display node details sidebar
- Request and integrate neighbor data

**Props Interface**:
```typescript
interface GraphVisualizerProps {
  graphData: {
    nodes: Node[];
    edges: Edge[];
  };
  onNodeClick: (node: Node) => void;
  onExpandNeighbors: (nodeId: string) => void;
}

interface Node {
  id: string;
  type: string;
  attributes: Record<string, any>;
}

interface Edge {
  source: string;
  target: string;
  relationship: string;
}
```

**Color Scheme**:
- Order: Blue (#4A90E2)
- OrderItem: Light Blue (#7FB3D5)
- Product: Green (#50C878)
- Customer: Orange (#FF8C42)
- Delivery: Purple (#9B59B6)
- Invoice: Red (#E74C3C)
- Payment: Yellow (#F39C12)

**State Management**:
```typescript
interface GraphState {
  nodes: Node[];
  edges: Edge[];
  selectedNode: Node | null;
  loading: boolean;
}
```

#### 2. Chat Interface Component

**Responsibilities**:
- Display conversation thread
- Handle user input
- Send queries to backend
- Display loading states

**Props Interface**:
```typescript
interface ChatInterfaceProps {
  onQuerySubmit: (query: string) => Promise<void>;
}

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  sql?: string;
}
```

**State Management**:
```typescript
interface ChatState {
  messages: Message[];
  inputValue: string;
  loading: boolean;
}
```

#### 3. Main App Component

**Responsibilities**:
- Coordinate Graph Visualizer and Chat Interface
- Manage API calls
- Handle application state

**State Management**:
```typescript
interface AppState {
  graphData: {
    nodes: Node[];
    edges: Edge[];
  };
  chatMessages: Message[];
  selectedNode: Node | null;
  loading: {
    graph: boolean;
    chat: boolean;
  };
}
```

## Data Models

### Database Schema

**orders table**:
```sql
CREATE TABLE orders (
    order_id INTEGER PRIMARY KEY,
    customer_id INTEGER NOT NULL,
    order_date TEXT NOT NULL,
    total_amount REAL NOT NULL,
    status TEXT,
    FOREIGN KEY (customer_id) REFERENCES customers(customer_id)
);
```

**order_items table**:
```sql
CREATE TABLE order_items (
    order_item_id INTEGER PRIMARY KEY,
    order_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL,
    unit_price REAL NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(order_id),
    FOREIGN KEY (product_id) REFERENCES products(product_id)
);
```

**products table**:
```sql
CREATE TABLE products (
    product_id INTEGER PRIMARY KEY,
    product_name TEXT NOT NULL,
    category TEXT,
    unit_price REAL NOT NULL,
    stock_quantity INTEGER
);
```

**customers table**:
```sql
CREATE TABLE customers (
    customer_id INTEGER PRIMARY KEY,
    customer_name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    address TEXT
);
```

**deliveries table**:
```sql
CREATE TABLE deliveries (
    delivery_id INTEGER PRIMARY KEY,
    order_id INTEGER NOT NULL,
    delivery_date TEXT NOT NULL,
    delivery_status TEXT,
    tracking_number TEXT,
    FOREIGN KEY (order_id) REFERENCES orders(order_id)
);
```

**invoices table**:
```sql
CREATE TABLE invoices (
    invoice_id INTEGER PRIMARY KEY,
    order_id INTEGER NOT NULL,
    invoice_date TEXT NOT NULL,
    invoice_amount REAL NOT NULL,
    payment_status TEXT,
    FOREIGN KEY (order_id) REFERENCES orders(order_id)
);
```

**payments table**:
```sql
CREATE TABLE payments (
    payment_id INTEGER PRIMARY KEY,
    invoice_id INTEGER NOT NULL,
    payment_date TEXT NOT NULL,
    payment_amount REAL NOT NULL,
    payment_method TEXT,
    FOREIGN KEY (invoice_id) REFERENCES invoices(invoice_id)
);
```

### Graph Data Model

**Node Structure**:
```python
{
    "id": str,           # Format: "{entity_type}_{primary_key}"
    "type": str,         # One of: Order, OrderItem, Product, Customer, Delivery, Invoice, Payment
    "attributes": dict   # All columns from the database row
}
```

**Edge Structure**:
```python
{
    "source": str,       # Source node ID
    "target": str,       # Target node ID
    "relationship": str  # Descriptive name (e.g., "has_item", "belongs_to")
}
```

**Example Graph Node**:
```json
{
  "id": "order_1001",
  "type": "Order",
  "attributes": {
    "order_id": 1001,
    "customer_id": 5,
    "order_date": "2024-01-15",
    "total_amount": 2500.00,
    "status": "completed"
  }
}
```

**Example Graph Edge**:
```json
{
  "source": "order_1001",
  "target": "customer_5",
  "relationship": "placed_by"
}
```

### API Data Transfer Objects

**GraphDataDTO**:
```typescript
interface GraphDataDTO {
  nodes: NodeDTO[];
  edges: EdgeDTO[];
}

interface NodeDTO {
  id: string;
  type: string;
  attributes: Record<string, any>;
}

interface EdgeDTO {
  source: string;
  target: string;
  relationship: string;
}
```

**ChatRequestDTO**:
```typescript
interface ChatRequestDTO {
  query: string;
  history: MessageDTO[];
}

interface MessageDTO {
  role: 'user' | 'assistant';
  content: string;
}
```

**ChatResponseDTO**:
```typescript
interface ChatResponseDTO {
  answer: string;
  sql?: string;
  rejected: boolean;
}
```



## Correctness Properties

A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.

### Property 1: CSV to Table Mapping Completeness

For any CSV file in the `/data/` directory with a valid ERP entity name (orders, deliveries, invoices, payments, customers, products), there shall exist a corresponding SQLite table with the same name, and the table shall contain all rows from the CSV file.

**Validates: Requirements 1.2**

### Property 2: Foreign Key Referential Integrity

For all foreign key relationships defined in the database schema (Order→Customer, OrderItem→Order, OrderItem→Product, Delivery→Order, Invoice→Order, Payment→Invoice), every foreign key value in the source table shall reference an existing primary key in the target table.

**Validates: Requirements 1.3**

### Property 3: Graph Node Completeness

For any state of the SQLite database, the total number of nodes in the NetworkX graph shall equal the sum of row counts across all tables (orders + deliveries + invoices + payments + customers + products + order_items).

**Validates: Requirements 2.1**

### Property 4: Node Type Consistency

For all nodes in the graph, the type attribute shall match one of the valid entity types: "Order", "OrderItem", "Product", "Customer", "Delivery", "Invoice", or "Payment".

**Validates: Requirements 2.2**

### Property 5: Node Attribute Completeness

For any node in the graph, the node's attributes dictionary shall contain all column names and values from the corresponding database row, with no missing or extra attributes.

**Validates: Requirements 2.3**

### Property 6: Edge Existence for Foreign Keys

For all foreign key relationships in the database schema, if a row in table A has a foreign key referencing a row in table B, then there shall exist a directed edge in the graph from the node representing the A row to the node representing the B row.

**Validates: Requirements 2.4**

### Property 7: API Response Structure Validity

For all GET requests to `/api/graph` (with or without filters), the response shall be valid JSON with exactly two top-level keys: "nodes" (array) and "edges" (array).

**Validates: Requirements 2.5**

### Property 8: Graph Response Size Limit

For any GET request to `/api/graph` without an entity_type filter, when the total graph contains more than 500 nodes, the response shall contain exactly 500 nodes.

**Validates: Requirements 2.6**

### Property 9: Entity Type Filter Accuracy

For any GET request to `/api/graph?entity_type={type}`, all nodes in the response shall have a type attribute equal to the specified entity type, and no nodes of other types shall be included.

**Validates: Requirements 2.7**

### Property 10: Color Consistency by Entity Type

For all nodes in the graph visualization with the same entity type, they shall be rendered with the same color, and nodes of different entity types shall have distinct colors.

**Validates: Requirements 3.3**

### Property 11: Neighbor Query Accuracy

For any node ID, the set of nodes returned by GET `/api/graph/neighbors/:id` shall exactly equal the set of nodes that are directly connected to the specified node via edges in the graph (either as source or target).

**Validates: Requirements 3.6**

### Property 12: Chat History Persistence

For any sequence of chat interactions, all messages (both user queries and assistant responses) shall remain in the chat thread in chronological order, and no messages shall be lost or reordered.

**Validates: Requirements 4.5**

### Property 13: Guardrail Rejection Message Consistency

For all queries where the guardrail LLM responds with "NO", the backend response shall contain the exact message: "This system is designed to answer questions related to the provided dataset only."

**Validates: Requirements 5.2**

### Property 14: SQL Execution Prevention on Rejection

For all queries where the guardrail returns a rejection (responds with "NO"), zero SQL queries shall be executed against the SQLite database.

**Validates: Requirements 5.4**

### Property 15: Prompt Variable Substitution Completeness

For all LLM requests (SQL generation and answer generation), the prompts shall have all template variables properly substituted: {schema} shall contain the complete database schema, {query} shall contain the user's original question, and {results} shall contain the complete SQL query results.

**Validates: Requirements 6.3, 6.4, 6.5**

## Error Handling

### Backend Error Handling

**Data Ingestion Errors**:
- **Missing CSV files**: Log warning and continue with available files
- **Malformed CSV**: Log error with file name and line number, skip problematic rows
- **Schema inference failure**: Use default TEXT type for ambiguous columns
- **Database connection failure**: Raise exception and prevent server startup

**Graph Construction Errors**:
- **Missing foreign key target**: Log warning, skip edge creation (maintain referential integrity in graph)
- **Duplicate node IDs**: Use composite key format `{table}_{primary_key}` to ensure uniqueness
- **Memory overflow**: Implement pagination for large graphs (500 node limit)

**Query Processing Errors**:
- **LLM API failure**: Return user-friendly message: "Unable to process query at this time. Please try again."
- **Invalid SQL generation**: Catch SQL syntax errors, log the generated SQL, return: "Unable to generate valid query. Please rephrase your question."
- **SQL execution timeout**: Set 30-second timeout, return: "Query took too long to execute. Please try a more specific question."
- **Empty result set**: Return: "No data found matching your query."
- **Guardrail API failure**: Default to rejection (fail-safe approach)

**API Endpoint Errors**:
- **Invalid node ID in /api/graph/neighbors/:id**: Return 404 with message: "Node not found"
- **Invalid entity_type filter**: Return 400 with message: "Invalid entity type. Must be one of: Order, OrderItem, Product, Customer, Delivery, Invoice, Payment"
- **Malformed request body**: Return 422 with validation error details

### Frontend Error Handling

**Network Errors**:
- **API request timeout**: Display: "Request timed out. Please check your connection and try again."
- **Server unreachable**: Display: "Unable to connect to server. Please try again later."
- **HTTP 500 errors**: Display: "Server error occurred. Please try again."

**Graph Visualization Errors**:
- **Empty graph data**: Display message: "No data available to visualize"
- **Rendering failure**: Fallback to simple list view of nodes
- **Node click on non-existent node**: Silently ignore (defensive programming)

**Chat Interface Errors**:
- **Empty query submission**: Prevent submission, show validation message: "Please enter a question"
- **Query too long (>1000 chars)**: Show validation message: "Query is too long. Please keep it under 1000 characters."

### Error Response Format

All API errors shall follow this consistent format:

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable error message",
    "details": {}
  }
}
```

## Testing Strategy

### Dual Testing Approach

The system requires both unit testing and property-based testing for comprehensive coverage:

- **Unit tests**: Verify specific examples, edge cases, error conditions, and integration points
- **Property tests**: Verify universal properties across all inputs through randomization

Unit tests focus on concrete scenarios and edge cases, while property tests ensure general correctness across a wide range of inputs. Together, they provide complementary coverage.

### Property-Based Testing

**Framework Selection**:
- **Backend (Python)**: Use Hypothesis library for property-based testing
- **Frontend (TypeScript)**: Use fast-check library for property-based testing

**Configuration**:
- Each property test shall run a minimum of 100 iterations
- Each test shall include a comment tag referencing the design document property
- Tag format: `# Feature: erp-graph-system, Property {number}: {property_text}`

**Property Test Examples**:

```python
# Feature: erp-graph-system, Property 3: Graph Node Completeness
@given(st.lists(st.dictionaries(...)))
def test_graph_node_completeness(database_rows):
    """For any database state, node count equals total row count"""
    # Setup database with generated rows
    # Build graph
    # Assert: len(graph.nodes) == sum(row counts)
```

```python
# Feature: erp-graph-system, Property 9: Entity Type Filter Accuracy
@given(st.sampled_from(["Order", "Product", "Customer", ...]))
def test_entity_type_filter(entity_type):
    """For any entity type filter, all returned nodes match that type"""
    # Make API request with entity_type filter
    # Assert: all(node.type == entity_type for node in response.nodes)
```

```python
# Feature: erp-graph-system, Property 14: SQL Execution Prevention on Rejection
@given(st.text())
def test_no_sql_on_rejection(query):
    """For all rejected queries, zero SQL queries are executed"""
    # Mock guardrail to return "NO"
    # Track SQL execution count
    # Process query
    # Assert: sql_execution_count == 0
```

### Unit Testing

**Backend Unit Tests**:

1. **Data Ingestion**:
   - Test CSV parsing with valid data
   - Test handling of missing CSV files
   - Test malformed CSV handling
   - Test schema inference for various data types
   - Test foreign key relationship preservation

2. **Graph Construction**:
   - Test node creation from database rows
   - Test edge creation for each foreign key type
   - Test graph serialization to JSON
   - Test 500 node limit enforcement
   - Test entity type filtering

3. **Query Processing**:
   - Test guardrail with on-topic queries (should pass)
   - Test guardrail with off-topic queries (should reject)
   - Test SQL generation with example queries
   - Test SQL execution with valid queries
   - Test answer generation with sample results
   - Test error handling for LLM API failures

4. **API Endpoints**:
   - Test GET /api/graph with no filters
   - Test GET /api/graph with entity_type filter
   - Test GET /api/graph/neighbors/:id with valid ID
   - Test GET /api/graph/neighbors/:id with invalid ID (404)
   - Test POST /api/chat with valid payload
   - Test POST /api/chat with malformed payload (422)

**Frontend Unit Tests**:

1. **Graph Visualizer Component**:
   - Test rendering with empty graph data
   - Test rendering with sample graph data
   - Test node click handler invocation
   - Test sidebar display on node selection
   - Test color assignment by entity type

2. **Chat Interface Component**:
   - Test message display in thread
   - Test user input handling
   - Test query submission
   - Test loading state display
   - Test error message display

3. **Integration Tests**:
   - Test full query flow from input to answer display
   - Test graph expansion on node click
   - Test conversation history maintenance

### Example Query Testing

The three example queries from Requirement 7 shall have dedicated integration tests:

1. **"Which products are associated with the highest number of billing documents?"**
   - Setup: Create test database with known products and invoices
   - Execute: Submit query through full pipeline
   - Verify: Answer contains correct products in descending order

2. **"Trace the full flow of billing document [ID]"**
   - Setup: Create test database with complete chain (Order → Delivery → Invoice → Payment)
   - Execute: Submit query with specific invoice ID
   - Verify: Answer includes all connected entities in the chain

3. **"Identify sales orders that have been delivered but not billed"**
   - Setup: Create test database with orders having deliveries but no invoices
   - Execute: Submit query
   - Verify: Answer lists only orders meeting criteria

### Test Coverage Goals

- **Backend**: Minimum 80% code coverage
- **Frontend**: Minimum 70% code coverage
- **Property tests**: All 15 correctness properties implemented
- **Integration tests**: All critical user flows covered

### Continuous Testing

- Run unit tests on every commit
- Run property tests (with reduced iterations) on every commit
- Run full property test suite (100+ iterations) nightly
- Run integration tests before deployment
