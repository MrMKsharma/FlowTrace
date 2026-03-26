import React, { useState, useRef, useEffect } from 'react';
import { apiClient } from '../api/config';

const ChatInterface = () => {
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef(null);

  // Auto-scroll to bottom when new messages arrive
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!inputValue.trim()) {
      return;
    }

    const userQuery = inputValue.trim();
    setInputValue('');

    // Add user message to thread
    const userMessage = { role: 'user', content: userQuery };
    setMessages(prev => [...prev, userMessage]);

    // Set loading state
    setIsLoading(true);

    try {
      // Build conversation history for API
      const history = messages.map(msg => ({
        role: msg.role,
        content: msg.content
      }));

      // POST to /api/chat endpoint
      const response = await apiClient.post('/api/chat', {
        query: userQuery,
        history: history
      });

      // Add assistant response to thread
      const assistantMessage = {
        role: 'assistant',
        content: response.data.answer,
        rejected: response.data.rejected || false
      };
      setMessages(prev => [...prev, assistantMessage]);

    } catch (err) {
      console.error('Chat error:', err);
      
      // Display error message in chat
      const errorMessage = {
        role: 'assistant',
        content: err.response?.data?.detail || 'An error occurred while processing your query. Please try again.',
        isError: true
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="chat-panel">
      <div className="chat-header">
        <h2>FlowTrace</h2>
      </div>

      <div className="chat-messages">
        {messages.length === 0 && (
          <div className="chat-welcome">
            <p>Ask questions about your ERP data:</p>
            <ul>
              <li>Which products have the most orders?</li>
              <li>Show me unpaid invoices</li>
              <li>What is the total revenue?</li>
            </ul>
          </div>
        )}

        {messages.map((message, index) => (
          <div
            key={index}
            className={`chat-message ${message.role} ${message.isError ? 'error' : ''} ${message.rejected ? 'rejected' : ''}`}
          >
            <div className="message-role">
              {message.role === 'user' ? 'You' : 'Assistant'}
            </div>
            <div className="message-content" style={{ whiteSpace: 'pre-wrap' }}>
              {message.content}
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="chat-message assistant loading">
            <div className="message-role">Assistant</div>
            <div className="message-content">
              <span className="loading-dots">Thinking...</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      <form className="chat-input-form" onSubmit={handleSubmit}>
        <input
          type="text"
          className="chat-input"
          placeholder="Ask a question about your ERP data..."
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          disabled={isLoading}
        />
        <button
          type="submit"
          className="chat-submit"
          disabled={isLoading || !inputValue.trim()}
        >
          Send
        </button>
      </form>
    </div>
  );
};

export default ChatInterface;
