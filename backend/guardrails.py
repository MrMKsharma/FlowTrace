"""
Guardrails Module
Validates query relevance to ensure queries are related to ERP data
"""
import logging
from llm_client import get_client

logger = logging.getLogger(__name__)

# Rejection message for off-topic queries
REJECTION_MESSAGE = "This system is designed to answer questions related to the provided dataset only."


def validate_query_relevance(query: str) -> tuple[bool, str]:
    """
    Validate if a user query is relevant to ERP business data
    
    Uses LLM to determine if the query is related to orders, deliveries, 
    invoices, payments, customers, or products.
    
    Args:
        query: The user's natural language query
    
    Returns:
        Tuple of (is_relevant, message):
        - is_relevant: True if query passes validation, False if rejected
        - message: Empty string if relevant, rejection message if not relevant
    """
    try:
        client = get_client()
        
        # Construct guardrail prompt
        guardrail_prompt = (
            f"Is this question related to business data about sales orders, deliveries, "
            f"billing documents, payments, customers (business partners), or products in a SAP Order-to-Cash system? "
            f"Answer YES or NO only.\n\n"
            f"Question: {query}"
        )
        
        logger.info(f"Validating query relevance: {query[:50]}...")
        
        # Get LLM response
        response = client.send_prompt(guardrail_prompt)
        
        # Parse response - check if it contains YES or NO
        response_upper = response.upper().strip()
        
        if "YES" in response_upper:
            logger.info("Query passed guardrail validation")
            return True, ""
        elif "NO" in response_upper:
            logger.info("Query rejected by guardrail validation")
            return False, REJECTION_MESSAGE
        else:
            # If response is unclear, default to rejection for safety
            logger.warning(f"Unclear guardrail response: {response}. Defaulting to rejection.")
            return False, REJECTION_MESSAGE
    
    except Exception as e:
        logger.error(f"Error in guardrail validation: {e}")
        # On error, reject the query for safety
        return False, "An error occurred while validating your query. Please try again."
