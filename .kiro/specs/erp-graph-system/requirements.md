# Requirements Document

## Introduction

The ERP Graph Query System is a full-stack application that ingests ERP dataset from CSV files, constructs a graph of interconnected business entities, visualizes the graph, and enables natural language querying through an LLM-powered conversational interface. The system ensures all LLM responses are grounded in actual SQL query results and rejects off-topic queries.

## Glossary

- **Backend**: The FastAPI Python server that handles data ingestion, graph construction, and API endpoints
- **Frontend**: The React + Vite web application that displays the graph visualization and chat interface
- **Graph**: A NetworkX directed graph representing ERP entities as nodes and their relationships as edges
- **Entity**: A single row from an ERP table (Order, Delivery, Invoice, Payment, Customer, or Product)
- **Node**: A graph vertex representing one Entity with all its column data as attributes
- **Edge**: A directed graph connection representing a foreign key relationship between two Entities
- **LLM**: Large Language Model (Google Gemini API) used for natural language query processing
- **Guardrail**: A validation mechanism that checks if user queries are relevant to the ERP dataset
- **SQL_Generator**: The LLM component that converts natural language queries to SQL
- **Answer_Generator**: The LLM component that converts SQL results to natural language responses
- **Chat_Interface**: The conversational UI panel where users submit queries and view responses
- **Graph_Visualizer**: The react-force-graph-2d component that renders the interactive graph
- **Schema**: The SQLite database structure including table names, column names, and relationships

## Requirements

### Requirement 1: Data Ingestion on Startup

**User Story:** As a system administrator, I want the Backend to automatically load ERP data from CSV files on startup, so that the data is immediately available for querying and visualization.

#### Acceptance Criteria

1. WHEN the Backend starts, THE Backend SHALL read all CSV files from the `/data/` directory
2. WHEN CSV files are read, THE Backend SHALL load the data into SQLite tables named: orders, deliveries, invoices, payments, customers, products
3. WHEN loading data into SQLite, THE Backend SHALL preserve foreign key relationships between tables
4. WHEN data loading completes, THE Backend SHALL log the row count for each table
5. THE Backend SHALL complete data ingestion before accepting API requests

#### Correctness Properties

1. **Completeness Invariant**: For all CSV files in `/data/`, there SHALL exist a corresponding SQLite table with all rows loaded
2. **Row Count Property**: The number of rows in each SQLite table SHALL equal the number of data rows in the corresponding CSV file
3. **Foreign Key Integrity**: For all foreign key relationships defined in the Schema, the referenced entity SHALL exist in the target table

### Requirement 2: Graph Construction from Database

**User Story:** As a developer, I want the Backend to construct a NetworkX graph from the SQLite data, so that entity relationships can be visualized and traversed.

#### Acceptance Criteria

1. WHEN the Backend constructs the Graph, THE Backend SHALL create one Node for each Entity row in the SQLite database
2. FOR each Node, THE Backend SHALL set a type attribute matching the source table name
3. FOR each Node, THE Backend SHALL include all column values from the Entity row as Node attributes
4. THE Backend SHALL create directed Edges based on these foreign key relationships:
   - Order → OrderItem (via order_id)
   - OrderItem → Product (via product_id)
   - Order → Customer (via customer_id)
   - Delivery → Order (via order_id)
   - Invoice → Order (via order_id)
   - Payment → Invoice (via invoice_id)
5. WHEN a GET request is made to `/api/graph`, THE Backend SHALL return JSON with structure `{ nodes: [...], edges: [...] }`
6. WHEN a GET request is made to `/api/graph` without filters, THE Backend SHALL limit the response to 500 Nodes maximum
7. WHEN a GET request is made to `/api/graph?entity_type={type}`, THE Backend SHALL return only Nodes matching the specified entity type

#### Correctness Properties

1. **Graph Completeness**: The total number of Nodes in the Graph SHALL equal the sum of row counts across all SQLite tables
2. **Edge Validity**: For all Edges in the Graph, both the source Node and target Node SHALL exist in the Graph
3. **Type Consistency**: For all Nodes, the type attribute SHALL match one of: "Order", "OrderItem", "Product", "Customer", "Delivery", "Invoice", "Payment"
4. **Bidirectional Relationship**: For each foreign key relationship in the Schema, there SHALL exist a corresponding Edge in the Graph

### Requirement 3: Interactive Graph Visualization

**User Story:** As a user, I want to visualize the ERP graph in an interactive interface, so that I can explore entity relationships visually.

#### Acceptance Criteria

1. THE Frontend SHALL display a two-panel layout with the Graph_Visualizer on the left and the Chat_Interface on the right
2. THE Frontend SHALL use react-force-graph-2d to render the Graph
3. THE Frontend SHALL assign a distinct color to each entity type in the Graph_Visualizer
4. WHEN a user clicks a Node, THE Frontend SHALL display a sidebar showing all Node attributes
5. WHEN a user clicks a Node, THE Frontend SHALL make a GET request to `/api/graph/neighbors/:id` to load connected Nodes
6. WHEN the Backend receives a GET request to `/api/graph/neighbors/:id`, THE Backend SHALL return all Nodes directly connected to the specified Node via Edges

#### Correctness Properties

1. **Visual Consistency**: For all Nodes of the same entity type, the Graph_Visualizer SHALL render them with the same color
2. **Click Response**: For all Node click events, the Frontend SHALL display the sidebar within 100ms
3. **Neighbor Accuracy**: For a given Node ID, the set of Nodes returned by `/api/graph/neighbors/:id` SHALL equal the set of Nodes connected by Edges in the Graph

### Requirement 4: Natural Language Query Processing

**User Story:** As a business analyst, I want to ask questions about ERP data in natural language, so that I can get insights without writing SQL queries.

#### Acceptance Criteria

1. THE Frontend SHALL provide a Chat_Interface panel where users can type natural language queries
2. WHEN a user submits a query, THE Frontend SHALL POST to `/api/chat` with payload `{ query: string, history: [...] }`
3. WHEN the Backend receives a POST to `/api/chat`, THE Backend SHALL execute this workflow:
   - Step 1: Perform Guardrail validation (see Requirement 5)
   - Step 2: Send Schema and user query to the SQL_Generator to obtain SQL
   - Step 3: Execute the generated SQL on the SQLite database
   - Step 4: Send SQL results and original query to the Answer_Generator to obtain natural language answer
   - Step 5: Return the answer to the Frontend
4. WHEN the Backend returns an answer, THE Frontend SHALL display it in the Chat_Interface as a new message
5. THE Frontend SHALL display all chat messages in a scrollable thread maintaining conversation history

#### Correctness Properties

1. **Grounding Property**: For all answers returned by the Answer_Generator, the answer SHALL be derivable from the SQL query results (no hallucination)
2. **SQL Validity**: For all SQL queries generated by the SQL_Generator, the query SHALL execute successfully on the SQLite database without syntax errors
3. **Schema Compliance**: For all SQL queries generated by the SQL_Generator, all referenced table names and column names SHALL exist in the Schema
4. **Response Completeness**: For all user queries that pass Guardrail validation, the Backend SHALL return a natural language answer

### Requirement 5: Query Relevance Guardrails

**User Story:** As a system owner, I want to reject off-topic queries, so that the system is only used for its intended purpose of ERP data analysis.

#### Acceptance Criteria

1. WHEN the Backend receives a user query, THE Backend SHALL send the query to the LLM with this prompt: "Is this question related to business data about orders, deliveries, invoices, payments, customers, or products? Answer YES or NO only."
2. WHEN the LLM responds with "NO", THE Backend SHALL return the message: "This system is designed to answer questions related to the provided dataset only."
3. WHEN the LLM responds with "YES", THE Backend SHALL proceed with SQL generation
4. WHEN the Guardrail returns a rejection message, THE Backend SHALL not execute any SQL queries

#### Correctness Properties

1. **Rejection Consistency**: For all queries unrelated to orders, deliveries, invoices, payments, customers, or products, the Guardrail SHALL return "NO"
2. **No SQL on Rejection**: For all queries where the Guardrail returns "NO", zero SQL queries SHALL be executed on the SQLite database
3. **Acceptance Consistency**: For all queries explicitly mentioning orders, deliveries, invoices, payments, customers, or products, the Guardrail SHALL return "YES"

### Requirement 6: LLM Prompting Strategy

**User Story:** As a developer, I want well-defined LLM prompts, so that the system generates accurate SQL and grounded answers.

#### Acceptance Criteria

1. WHEN generating SQL, THE Backend SHALL use this system prompt for the SQL_Generator:
   ```
   You are a SQLite analyst for an ERP system.
   Schema: {schema}
   Rules:
   - Write valid SQLite SQL only
   - Return ONLY the SQL query, no explanation
   - Use JOINs across tables when needed
   - Never hallucinate column names — use only the schema provided
   ```
2. WHEN generating natural language answers, THE Backend SHALL use this prompt for the Answer_Generator:
   ```
   You are an ERP data analyst. The user asked: "{query}"
   The SQL query returned these results: {results}
   Provide a clear, concise natural language answer based only on this data.
   ```
3. THE Backend SHALL substitute `{schema}` with the actual SQLite Schema definition
4. THE Backend SHALL substitute `{query}` with the user's original natural language query
5. THE Backend SHALL substitute `{results}` with the actual SQL query results

#### Correctness Properties

1. **Prompt Consistency**: For all SQL generation requests, the SQL_Generator SHALL receive the exact system prompt specified in AC-1
2. **Schema Inclusion**: For all SQL generation requests, the prompt SHALL include the complete Schema with all table names, column names, and data types
3. **Result Grounding**: For all answer generation requests, the prompt SHALL include the complete SQL query results

### Requirement 7: Example Query Support

**User Story:** As a business analyst, I want to ask common ERP questions, so that I can gain insights about products, orders, and billing.

#### Acceptance Criteria

1. WHEN a user submits the query "Which products are associated with the highest number of billing documents?", THE Backend SHALL return a natural language answer identifying the top products by billing document count
2. WHEN a user submits the query "Trace the full flow of billing document [ID]", THE Backend SHALL return a natural language answer showing the complete chain: Order → Delivery → Invoice → Payment for the specified billing document ID
3. WHEN a user submits the query "Identify sales orders that have been delivered but not billed", THE Backend SHALL return a natural language answer listing orders with associated deliveries but no associated invoices

#### Correctness Properties

1. **Query Success Rate**: For all three example queries, the Backend SHALL return a valid natural language answer without errors
2. **Answer Accuracy**: For the query about products with highest billing documents, the returned products SHALL match the result of: `SELECT product_id, COUNT(DISTINCT invoice_id) FROM ... GROUP BY product_id ORDER BY COUNT DESC`
3. **Traceability**: For the billing document flow query, the answer SHALL include all connected entities: Order, Delivery, Invoice, and Payment (where they exist)
4. **Delivered-Not-Billed Accuracy**: For the delivered-but-not-billed query, the returned orders SHALL have at least one Delivery record AND zero Invoice records

### Requirement 8: Documentation and Setup

**User Story:** As a new developer, I want comprehensive documentation, so that I can understand the system architecture and run it locally.

#### Acceptance Criteria

1. THE project SHALL include a README.md file in the root directory
2. THE README.md SHALL contain an architecture overview section explaining the Backend, Frontend, Graph, and LLM components
3. THE README.md SHALL explain why SQLite was chosen as the database
4. THE README.md SHALL document the LLM prompting strategy for both SQL generation and answer generation
5. THE README.md SHALL explain the Guardrails approach and its purpose
6. THE README.md SHALL provide step-by-step instructions for running the application locally
7. THE README.md SHALL list all required environment variables (including Google Gemini API key)

#### Correctness Properties

1. **Setup Completeness**: Following the README.md instructions SHALL result in a running application accessible via web browser
2. **Environment Variable Coverage**: The README.md SHALL document all environment variables required for the Backend to start successfully
3. **Architecture Accuracy**: The architecture overview SHALL accurately describe the data flow from CSV ingestion through graph construction to LLM-powered querying

---

## Out of Scope

The following items are explicitly excluded from this specification:

- User authentication and authorization
- Real-time data updates or live synchronization
- Multi-user session management
- Production-grade error handling beyond basic try/catch blocks
- Data persistence beyond SQLite
- Horizontal scaling or load balancing
- Advanced security features (SQL injection prevention beyond parameterized queries)
- Mobile responsive design optimization
- Offline mode support
- Data export functionality
- Custom graph layout algorithms
- Performance optimization for datasets larger than 10,000 entities
