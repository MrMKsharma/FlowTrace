"""
ERP Graph Query System - FastAPI Backend
Main application entry point
"""
import os
import logging
import sqlite3
from contextlib import asynccontextmanager
from typing import List, Dict, Any, Optional
from fastapi import FastAPI, Query, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from dotenv import load_dotenv
import networkx as nx

from data_loader import load_jsonl_data, get_db_connection
from graph_builder import build_graph
from guardrails import validate_query_relevance
from sql_generator import generate_sql
from answer_generator import generate_answer

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Load environment variables
load_dotenv()

# Validate required environment variables
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
if not GEMINI_API_KEY:
    logger.warning("GEMINI_API_KEY not found in environment variables")

# Global graph storage
graph: nx.DiGraph = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Lifespan context manager for startup and shutdown events
    Ensures data ingestion completes before accepting API requests
    """
    global graph
    
    logger.info("Starting ERP Graph Query System...")
    
    # Load JSONL data on startup
    try:
        load_jsonl_data()
        logger.info("Data ingestion completed successfully")
    except Exception as e:
        logger.error(f"Failed to load CSV data: {e}")
        raise
    
    # Build graph on startup
    try:
        graph = build_graph()
        logger.info("Graph construction completed successfully")
    except Exception as e:
        logger.error(f"Failed to build graph: {e}")
        raise
    
    yield
    
    # Cleanup on shutdown
    logger.info("Shutting down ERP Graph Query System...")


# Initialize FastAPI app
app = FastAPI(
    title="ERP Graph Query System",
    description="Backend API for ERP data ingestion, graph construction, and LLM-powered querying",
    version="1.0.0",
    lifespan=lifespan
)

# Configure CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, specify exact origins
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
async def root():
    """Health check endpoint"""
    return {
        "status": "ok",
        "message": "ERP Graph Query System API is running"
    }


@app.get("/health")
async def health_check():
    """Detailed health check endpoint"""
    return {
        "status": "healthy",
        "gemini_api_configured": bool(GEMINI_API_KEY)
    }


@app.get("/api/graph")
async def get_graph(entity_type: str = Query(None, description="Filter nodes by entity type")):
    """
    Get graph data with nodes and edges
    
    Args:
        entity_type: Optional filter to return only nodes of a specific type
    
    Returns:
        JSON with structure { nodes: [...], edges: [...] }
        Limited to 500 nodes maximum when no filters applied
    """
    if graph is None:
        raise HTTPException(status_code=500, detail="Graph not initialized")
    
    # Filter nodes by entity_type if provided
    if entity_type:
        filtered_nodes = [
            (node_id, node_data)
            for node_id, node_data in graph.nodes(data=True)
            if node_data.get("type") == entity_type
        ]
    else:
        # Limit to 500 nodes when no filter is applied
        all_nodes = list(graph.nodes(data=True))
        filtered_nodes = all_nodes[:500]
    
    # Build nodes list
    nodes = []
    node_ids_in_response = set()
    
    for node_id, node_data in filtered_nodes:
        node_ids_in_response.add(node_id)
        nodes.append({
            "id": node_id,
            **node_data
        })
    
    # Build edges list - only include edges where both nodes are in the response
    edges = []
    for source, target in graph.edges():
        if source in node_ids_in_response and target in node_ids_in_response:
            edges.append({
                "source": source,
                "target": target
            })
    
    return {
        "nodes": nodes,
        "edges": edges
    }


@app.get("/api/graph/neighbors/{node_id:path}")
async def get_neighbors(node_id: str):
    """
    Get all nodes directly connected to the specified node
    
    Args:
        node_id: The node ID in format "table_name:pk_value"
    
    Returns:
        JSON with structure { neighbors: [...] }
    """
    if graph is None:
        raise HTTPException(status_code=500, detail="Graph not initialized")
    
    if not graph.has_node(node_id):
        raise HTTPException(status_code=404, detail=f"Node '{node_id}' not found")
    
    # Get all neighbors (both predecessors and successors)
    predecessors = list(graph.predecessors(node_id))
    successors = list(graph.successors(node_id))
    
    # Combine and deduplicate
    neighbor_ids = set(predecessors + successors)
    
    # Build neighbors list with full node data
    neighbors = []
    for neighbor_id in neighbor_ids:
        node_data = graph.nodes[neighbor_id]
        neighbors.append({
            "id": neighbor_id,
            **node_data
        })
    
    return {
        "neighbors": neighbors
    }


# Request/Response models for chat endpoint
class ChatMessage(BaseModel):
    """Model for a single chat message"""
    role: str = Field(..., description="Message role: 'user' or 'assistant'")
    content: str = Field(..., description="Message content")


class ChatRequest(BaseModel):
    """Model for chat endpoint request"""
    query: str = Field(..., description="User's natural language query")
    history: List[ChatMessage] = Field(default=[], description="Conversation history")


class ChatResponse(BaseModel):
    """Model for chat endpoint response"""
    answer: str = Field(..., description="Natural language answer or error message")
    rejected: bool = Field(default=False, description="Whether query was rejected by guardrail")


@app.post("/api/chat", response_model=ChatResponse)
async def chat(request: ChatRequest):
    """
    Process natural language queries about ERP data
    
    Workflow:
    1. Validate query using guardrail
    2. If rejected, return rejection message
    3. If accepted, generate SQL using SQL_Generator
    4. Execute SQL on SQLite database
    5. Generate natural language answer from results
    6. Return answer to frontend
    
    Args:
        request: ChatRequest with query and conversation history
    
    Returns:
        ChatResponse with answer and rejection status
    """
    try:
        logger.info(f"Received chat query: {request.query[:100]}...")
        
        # Step 1: Guardrail validation
        is_relevant, rejection_message = validate_query_relevance(request.query)
        
        if not is_relevant:
            logger.info("Query rejected by guardrail")
            return ChatResponse(
                answer=rejection_message,
                rejected=True
            )
        
        # Step 2: Generate SQL
        try:
            sql_query = generate_sql(request.query)
            logger.info(f"Generated SQL: {sql_query}")
        except Exception as e:
            logger.error(f"SQL generation failed: {e}")
            raise HTTPException(
                status_code=500,
                detail=f"Failed to generate SQL query: {str(e)}"
            )
        
        # Step 3: Execute SQL on SQLite database
        try:
            conn = get_db_connection()
            cursor = conn.cursor()
            cursor.execute(sql_query)
            
            # Fetch results and convert to list of dictionaries
            columns = [description[0] for description in cursor.description]
            rows = cursor.fetchall()
            
            sql_results = [
                dict(zip(columns, row))
                for row in rows
            ]
            
            conn.close()
            
            logger.info(f"SQL execution successful. Retrieved {len(sql_results)} rows")
        
        except sqlite3.Error as e:
            logger.error(f"SQL execution failed: {e}")
            raise HTTPException(
                status_code=500,
                detail=f"Failed to execute SQL query: {str(e)}"
            )
        
        # Step 4: Generate natural language answer
        try:
            answer = generate_answer(request.query, sql_results)
            logger.info(f"Generated answer: {answer[:100]}...")
        except Exception as e:
            logger.error(f"Answer generation failed: {e}")
            raise HTTPException(
                status_code=500,
                detail=f"Failed to generate answer: {str(e)}"
            )
        
        # Step 5: Return answer
        return ChatResponse(
            answer=answer,
            rejected=False
        )
    
    except HTTPException:
        # Re-raise HTTP exceptions
        raise
    
    except Exception as e:
        logger.error(f"Unexpected error in chat endpoint: {e}")
        raise HTTPException(
            status_code=500,
            detail=f"An unexpected error occurred: {str(e)}"
        )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
