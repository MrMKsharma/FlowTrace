"""
Answer Generator Module
Converts SQL query results to natural language answers using LLM
"""
import logging
from typing import List, Dict, Any
from llm_client import get_client

logger = logging.getLogger(__name__)


def generate_answer(user_query: str, sql_results: List[Dict[str, Any]]) -> str:
    """
    Generate natural language answer from SQL query results
    
    Args:
        user_query: The user's original natural language question
        sql_results: List of dictionaries containing SQL query results
    
    Returns:
        Natural language answer string
    
    Raises:
        Exception: If answer generation fails
    """
    try:
        client = get_client()
        
        # Format results for the prompt
        results_text = format_results(sql_results)
        
        # Construct prompt as specified in Requirements 6.2
        prompt = f"""You are an ERP data analyst. The user asked: "{user_query}"
The SQL query returned these results: {results_text}

Provide a clear, concise natural language answer based only on this data.
IMPORTANT: Format your response in plain text without any markdown formatting (no asterisks, no bold, no italics).
Use bullet points with dashes (-) if listing items. Use proper spacing and line breaks for readability."""
        
        logger.info(f"Generating answer for query: {user_query[:50]}...")
        
        # Get LLM response
        response = client.send_prompt(prompt)
        
        logger.info(f"Generated answer: {response[:100]}...")
        
        return response
    
    except Exception as e:
        logger.error(f"Error generating answer: {e}")
        raise


def format_results(sql_results: List[Dict[str, Any]]) -> str:
    """
    Format SQL results into a readable string for the LLM
    
    Args:
        sql_results: List of dictionaries containing SQL query results
    
    Returns:
        Formatted string representation of results
    """
    if not sql_results:
        return "No results found."
    
    # If there are many results, limit to first 100 for context window
    limited_results = sql_results[:100]
    
    # Format as a simple text representation
    if len(limited_results) == 1:
        # Single result - format as key-value pairs
        result_str = ", ".join([f"{k}: {v}" for k, v in limited_results[0].items()])
        return result_str
    else:
        # Multiple results - format as a list
        result_lines = []
        for i, row in enumerate(limited_results, 1):
            row_str = ", ".join([f"{k}: {v}" for k, v in row.items()])
            result_lines.append(f"{i}. {row_str}")
        
        result_text = "\n".join(result_lines)
        
        # Add note if results were truncated
        if len(sql_results) > 100:
            result_text += f"\n\n(Showing first 100 of {len(sql_results)} results)"
        
        return result_text
