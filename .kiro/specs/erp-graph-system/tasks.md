# Implementation Plan: ERP Graph Query System

## Overview

This implementation plan breaks down the ERP Graph Query System into discrete coding tasks. The system consists of a Python FastAPI backend that ingests CSV data, constructs a NetworkX graph, and provides LLM-powered natural language querying, paired with a React frontend for graph visualization and chat interaction.

## Tasks

- [x] 1. Backend project setup and data ingestion
  - [x] 1.1 Initialize FastAPI project structure
    - Create backend directory with main.py, requirements.txt
    - Set up FastAPI app with CORS middleware
    - Configure environment variable loading for GEMINI_API_KEY
    - _Requirements: 1.5, 8.7_
  
  - [x] 1.2 Implement CSV data ingestion module
    - Create data_loader.py to read CSV files from /data/ directory
    - Load CSV data into SQLite database with tables: orders, deliveries, invoices, payments, customers, products
    - Implement foreign key relationship preservation
    - Add logging for row counts per table
    - _Requirements: 1.1, 1.2, 1.3, 1.4_
  
  - [x] 1.3 Write unit tests for data ingestion
    - Test CSV file reading with sample data
    - Test SQLite table creation and row insertion
    - Test row count logging
    - _Requirements: 1.1, 1.2, 1.4_

- [-] 2. Graph construction and storage
  - [x] 2.1 Implement NetworkX graph builder
    - Create graph_builder.py module
    - Build directed graph from SQLite data with nodes for each entity row
    - Set node type attribute matching source table name
    - Include all column values as node attributes
    - Create directed edges based on foreign key relationships (Order→OrderItem, OrderItem→Product, Order→Customer, Delivery→Order, Invoice→Order, Payment→Invoice)
    - _Requirements: 2.1, 2.2, 2.3, 2.4_
  
  - [x] 2.2 Write property test for graph construction
    - **Property 1: Graph Completeness**
    - **Validates: Requirements 2.1 (Correctness Property 1)**
    - Test that total nodes equals sum of all table row counts
  
  - [x] 2.3 Write property test for edge validity
    - **Property 2: Edge Validity**
    - **Validates: Requirements 2.2 (Correctness Property 2)**
    - Test that all edges connect existing nodes

- [x] 3. Graph API endpoints
  - [x] 3.1 Implement GET /api/graph endpoint
    - Return JSON with structure { nodes: [...], edges: [...] }
    - Limit response to 500 nodes maximum when no filters applied
    - Support ?entity_type= query parameter for filtering by node type
    - _Requirements: 2.5, 2.6, 2.7_
  
  - [x] 3.2 Implement GET /api/graph/neighbors/:id endpoint
    - Return all nodes directly connected to specified node via edges
    - _Requirements: 3.6_
  
  - [x] 3.3 Write unit tests for graph endpoints
    - Test /api/graph response structure and node limit
    - Test entity_type filtering
    - Test /api/graph/neighbors/:id with various node IDs
    - _Requirements: 2.5, 2.6, 2.7, 3.6_

- [x] 4. Checkpoint - Ensure backend graph functionality works
  - Ensure all tests pass, ask the user if questions arise.

- [x] 5. LLM integration and guardrails
  - [x] 5.1 Implement Gemini API client
    - Create llm_client.py module
    - Set up Google Gemini API connection using API key from environment
    - Implement function to send prompts and receive responses
    - _Requirements: 4.3, 6.1, 6.2_
  
  - [x] 5.2 Implement guardrail validation
    - Create guardrail function that checks query relevance
    - Send prompt: "Is this question related to business data about orders, deliveries, invoices, payments, customers, or products? Answer YES or NO only."
    - Return rejection message if LLM responds "NO"
    - _Requirements: 5.1, 5.2, 5.3, 5.4_
  
  - [x] 5.3 Implement SQL generation component
    - Create SQL_Generator that sends schema + user query to Gemini
    - Use system prompt from Requirements 6.1
    - Extract SQL query from LLM response
    - _Requirements: 4.3, 6.1, 6.3_
  
  - [x] 5.4 Implement answer generation component
    - Create Answer_Generator that converts SQL results to natural language
    - Use prompt template from Requirements 6.2
    - Substitute query and results into prompt
    - _Requirements: 4.3, 6.2, 6.4, 6.5_
  
  - [x] 5.5 Write unit tests for LLM components
    - Test guardrail with on-topic and off-topic queries
    - Test SQL generation with sample schema and queries
    - Test answer generation with sample results
    - _Requirements: 5.1, 5.2, 6.1, 6.2_

- [-] 6. Chat API endpoint
  - [x] 6.1 Implement POST /api/chat endpoint
    - Accept payload { query: string, history: [...] }
    - Execute workflow: guardrail → SQL generation → SQL execution → answer generation
    - Execute generated SQL on SQLite database
    - Return natural language answer to frontend
    - Handle errors and return appropriate error messages
    - _Requirements: 4.2, 4.3, 4.4_
  
  - [x] 6.2 Write integration tests for chat endpoint
    - Test complete workflow with example queries from Requirements 7
    - Test guardrail rejection flow
    - Test SQL execution errors
    - _Requirements: 4.2, 4.3, 7.1, 7.2, 7.3_

- [x] 7. Checkpoint - Ensure backend API is complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 8. Frontend project setup
  - [x] 8.1 Initialize React + Vite project
    - Create frontend directory with Vite + React setup
    - Install dependencies: react-force-graph-2d, axios
    - Set up basic project structure with components directory
    - _Requirements: 3.1, 3.2_
  
  - [x] 8.2 Create main layout component
    - Implement two-panel layout (left: graph, right: chat)
    - Set up responsive CSS for panel sizing
    - _Requirements: 3.1, 4.1_

- [x] 9. Graph visualization component
  - [x] 9.1 Implement GraphVisualizer component
    - Use react-force-graph-2d to render graph
    - Fetch graph data from GET /api/graph on component mount
    - Assign distinct colors to each entity type
    - _Requirements: 3.2, 3.3_
  
  - [x] 9.2 Implement node click interaction
    - Handle node click events to display sidebar with node attributes
    - Fetch neighbors via GET /api/graph/neighbors/:id on node click
    - Update graph with newly loaded neighbor nodes
    - _Requirements: 3.4, 3.5_
  
  - [x] 9.3 Write component tests for GraphVisualizer
    - Test graph rendering with mock data
    - Test node click handler
    - Test neighbor loading
    - _Requirements: 3.2, 3.4, 3.5_

- [x] 10. Chat interface component
  - [x] 10.1 Implement ChatInterface component
    - Create input field for user queries
    - Create scrollable message thread display
    - Maintain conversation history in component state
    - _Requirements: 4.1, 4.5_
  
  - [x] 10.2 Implement chat message submission
    - Handle form submission to POST /api/chat
    - Send payload with query and conversation history
    - Display returned answer as new message in thread
    - Handle loading states and errors
    - _Requirements: 4.2, 4.3, 4.4_
  
  - [x] 10.3 Write component tests for ChatInterface
    - Test message rendering
    - Test query submission
    - Test error handling
    - _Requirements: 4.1, 4.2, 4.4_

- [-] 11. Integration and wiring
  - [x] 11.1 Connect frontend to backend API
    - Configure API base URL for development and production
    - Set up axios interceptors for error handling
    - Test all API endpoints from frontend
    - _Requirements: 2.5, 3.6, 4.2_
  
  - [x] 11.2 Test example queries end-to-end
    - Test "Which products are associated with the highest number of billing documents?"
    - Test "Trace the full flow of billing document [ID]"
    - Test "Identify sales orders that have been delivered but not billed"
    - _Requirements: 7.1, 7.2, 7.3_

- [x] 12. Checkpoint - Ensure full system integration works
  - Ensure all tests pass, ask the user if questions arise.

- [x] 13. Documentation
  - [x] 13.1 Create comprehensive README.md
    - Write architecture overview explaining Backend, Frontend, Graph, and LLM components
    - Document why SQLite was chosen
    - Explain LLM prompting strategy for SQL generation and answer generation
    - Explain guardrails approach and purpose
    - Provide step-by-step local setup instructions
    - List all required environment variables (GEMINI_API_KEY)
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7_
  
  - [x] 13.2 Verify README instructions
    - Follow README setup steps in clean environment
    - Verify application runs successfully
    - _Requirements: 8.1, 8.6_

- [x] 14. Final checkpoint - Complete system validation
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Backend uses Python with FastAPI, NetworkX, SQLite, and Google Gemini API
- Frontend uses React with Vite and react-force-graph-2d
- Property tests validate universal correctness properties from the design
- Integration tests ensure end-to-end functionality with example queries
