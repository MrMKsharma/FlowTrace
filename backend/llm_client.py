"""
LLM Client Module
Handles communication with Google Gemini API using the new google.genai package
"""
import os
import logging
from google import genai
from google.genai import types
from typing import Optional

logger = logging.getLogger(__name__)


class GeminiClient:
    """Client for interacting with Google Gemini API"""
    
    def __init__(self, api_key: Optional[str] = None):
        """
        Initialize Gemini API client
        
        Args:
            api_key: Google Gemini API key. If not provided, reads from GEMINI_API_KEY environment variable
        """
        self.api_key = api_key or os.getenv("GEMINI_API_KEY")
        
        if not self.api_key:
            raise ValueError("GEMINI_API_KEY not found in environment variables")
        
        # Initialize the client with API key
        self.client = genai.Client(api_key=self.api_key)
        
        logger.info("Gemini API client initialized successfully")
    
    def send_prompt(self, prompt: str) -> str:
        """
        Send a prompt to Gemini and receive a response
        
        Args:
            prompt: The text prompt to send to the LLM
        
        Returns:
            The LLM's response as a string
        
        Raises:
            Exception: If the API call fails
        """
        try:
            logger.debug(f"Sending prompt to Gemini: {prompt[:100]}...")
            
            # Use the new API with gemini-2.5-flash model (latest available)
            response = self.client.models.generate_content(
                model='gemini-2.5-flash',
                contents=prompt
            )
            
            if not response or not response.text:
                raise ValueError("Empty response from Gemini API")
            
            result = response.text.strip()
            logger.debug(f"Received response from Gemini: {result[:100]}...")
            
            return result
        
        except Exception as e:
            logger.error(f"Error calling Gemini API: {e}")
            raise


# Global client instance
_client: Optional[GeminiClient] = None


def get_client() -> GeminiClient:
    """
    Get or create the global Gemini client instance
    
    Returns:
        GeminiClient instance
    """
    global _client
    
    if _client is None:
        _client = GeminiClient()
    
    return _client
