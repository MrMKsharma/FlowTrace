import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axios from 'axios';
import ChatInterface from './ChatInterface';

// Mock axios
vi.mock('axios');

describe('ChatInterface Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    
    // Mock scrollIntoView which is not available in jsdom
    Element.prototype.scrollIntoView = vi.fn();
  });

  /**
   * **Validates: Requirements 4.1**
   * Test that the component renders the chat interface with input field
   */
  it('should render chat interface with input field and submit button', () => {
    render(<ChatInterface />);

    // Verify header is present
    expect(screen.getByText('ERP Query Assistant')).toBeInTheDocument();

    // Verify input field is present
    const input = screen.getByPlaceholderText('Ask a question about your ERP data...');
    expect(input).toBeInTheDocument();

    // Verify submit button is present
    const submitButton = screen.getByRole('button', { name: 'Send' });
    expect(submitButton).toBeInTheDocument();
  });

  /**
   * **Validates: Requirements 4.1**
   * Test that welcome message is displayed when no messages exist
   */
  it('should display welcome message when chat is empty', () => {
    render(<ChatInterface />);

    // Verify welcome message is present
    expect(screen.getByText('Ask questions about your ERP data:')).toBeInTheDocument();
    expect(screen.getByText('Which products have the most orders?')).toBeInTheDocument();
    expect(screen.getByText('Show me unpaid invoices')).toBeInTheDocument();
    expect(screen.getByText('What is the total revenue?')).toBeInTheDocument();
  });

  /**
   * **Validates: Requirements 4.1, 4.2**
   * Test that user message is rendered after submission
   */
  it('should render user message after query submission', async () => {
    axios.post.mockResolvedValueOnce({
      data: { answer: 'Test response', rejected: false }
    });

    const user = userEvent.setup();
    render(<ChatInterface />);

    // Type a query
    const input = screen.getByPlaceholderText('Ask a question about your ERP data...');
    await user.type(input, 'Which products have the most orders?');

    // Submit the query
    const submitButton = screen.getByRole('button', { name: 'Send' });
    await user.click(submitButton);

    // Verify user message is displayed
    await waitFor(() => {
      expect(screen.getByText('You')).toBeInTheDocument();
      expect(screen.getByText('Which products have the most orders?')).toBeInTheDocument();
    });
  });

  /**
   * **Validates: Requirements 4.2, 4.3**
   * Test that query is submitted to correct endpoint with correct payload
   */
  it('should POST query to /api/chat endpoint with correct payload', async () => {
    axios.post.mockResolvedValueOnce({
      data: { answer: 'Product A has the most orders', rejected: false }
    });

    const user = userEvent.setup();
    render(<ChatInterface />);

    // Type and submit a query
    const input = screen.getByPlaceholderText('Ask a question about your ERP data...');
    await user.type(input, 'Which products have the most orders?');
    
    const submitButton = screen.getByRole('button', { name: 'Send' });
    await user.click(submitButton);

    // Verify API call was made with correct endpoint and payload
    await waitFor(() => {
      expect(axios.post).toHaveBeenCalledWith(
        'http://localhost:8000/api/chat',
        {
          query: 'Which products have the most orders?',
          history: []
        }
      );
    });
  });

  /**
   * **Validates: Requirements 4.2, 4.3**
   * Test that conversation history is included in subsequent requests
   */
  it('should include conversation history in subsequent requests', async () => {
    axios.post
      .mockResolvedValueOnce({
        data: { answer: 'Product A has the most orders', rejected: false }
      })
      .mockResolvedValueOnce({
        data: { answer: 'Product A costs $50', rejected: false }
      });

    const user = userEvent.setup();
    render(<ChatInterface />);

    // First query
    const input = screen.getByPlaceholderText('Ask a question about your ERP data...');
    await user.type(input, 'Which products have the most orders?');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    // Wait for first response
    await waitFor(() => {
      expect(screen.getByText('Product A has the most orders')).toBeInTheDocument();
    });

    // Second query
    await user.type(input, 'How much does it cost?');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    // Verify second API call includes history (note: rejected field is included in message state but filtered in history)
    await waitFor(() => {
      expect(axios.post).toHaveBeenNthCalledWith(
        2,
        'http://localhost:8000/api/chat',
        expect.objectContaining({
          query: 'How much does it cost?',
          history: expect.arrayContaining([
            expect.objectContaining({ role: 'user', content: 'Which products have the most orders?' }),
            expect.objectContaining({ role: 'assistant', content: 'Product A has the most orders' })
          ])
        })
      );
    });
  });

  /**
   * **Validates: Requirements 4.2, 4.4**
   * Test that assistant response is displayed after successful query
   */
  it('should display assistant response after successful query', async () => {
    axios.post.mockResolvedValueOnce({
      data: { answer: 'Product A has the most orders with 150 orders', rejected: false }
    });

    const user = userEvent.setup();
    render(<ChatInterface />);

    // Submit a query
    const input = screen.getByPlaceholderText('Ask a question about your ERP data...');
    await user.type(input, 'Which products have the most orders?');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    // Verify assistant response is displayed
    await waitFor(() => {
      expect(screen.getByText('Assistant')).toBeInTheDocument();
      expect(screen.getByText('Product A has the most orders with 150 orders')).toBeInTheDocument();
    });
  });

  /**
   * **Validates: Requirements 4.4**
   * Test that error message is displayed when API call fails
   */
  it('should display error message when API call fails', async () => {
    axios.post.mockRejectedValueOnce({
      response: { data: { detail: 'Database connection failed' } }
    });

    const user = userEvent.setup();
    render(<ChatInterface />);

    // Submit a query
    const input = screen.getByPlaceholderText('Ask a question about your ERP data...');
    await user.type(input, 'Which products have the most orders?');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    // Verify error message is displayed
    await waitFor(() => {
      expect(screen.getByText('Database connection failed')).toBeInTheDocument();
    });
  });

  /**
   * **Validates: Requirements 4.4**
   * Test that generic error message is displayed when no detail is provided
   */
  it('should display generic error message when error has no detail', async () => {
    axios.post.mockRejectedValueOnce(new Error('Network error'));

    const user = userEvent.setup();
    render(<ChatInterface />);

    // Submit a query
    const input = screen.getByPlaceholderText('Ask a question about your ERP data...');
    await user.type(input, 'Which products have the most orders?');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    // Verify generic error message is displayed
    await waitFor(() => {
      expect(screen.getByText('An error occurred while processing your query. Please try again.')).toBeInTheDocument();
    });
  });

  /**
   * Test that loading state is displayed while waiting for response
   */
  it('should display loading state while waiting for response', async () => {
    // Mock a delayed response
    axios.post.mockImplementation(() => 
      new Promise((resolve) => 
        setTimeout(() => resolve({ data: { answer: 'Test response', rejected: false } }), 100)
      )
    );

    const user = userEvent.setup();
    render(<ChatInterface />);

    // Submit a query
    const input = screen.getByPlaceholderText('Ask a question about your ERP data...');
    await user.type(input, 'Which products have the most orders?');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    // Verify loading state is displayed
    expect(screen.getByText('Thinking...')).toBeInTheDocument();

    // Wait for response
    await waitFor(() => {
      expect(screen.queryByText('Thinking...')).not.toBeInTheDocument();
    });
  });

  /**
   * Test that input is cleared after submission
   */
  it('should clear input field after query submission', async () => {
    axios.post.mockResolvedValueOnce({
      data: { answer: 'Test response', rejected: false }
    });

    const user = userEvent.setup();
    render(<ChatInterface />);

    // Type and submit a query
    const input = screen.getByPlaceholderText('Ask a question about your ERP data...');
    await user.type(input, 'Which products have the most orders?');
    
    expect(input).toHaveValue('Which products have the most orders?');
    
    await user.click(screen.getByRole('button', { name: 'Send' }));

    // Verify input is cleared
    await waitFor(() => {
      expect(input).toHaveValue('');
    });
  });

  /**
   * Test that submit button is disabled while loading
   */
  it('should disable submit button while loading', async () => {
    // Mock a delayed response
    axios.post.mockImplementation(() => 
      new Promise((resolve) => 
        setTimeout(() => resolve({ data: { answer: 'Test response', rejected: false } }), 100)
      )
    );

    const user = userEvent.setup();
    render(<ChatInterface />);

    // Submit a query
    const input = screen.getByPlaceholderText('Ask a question about your ERP data...');
    await user.type(input, 'Which products have the most orders?');
    
    const submitButton = screen.getByRole('button', { name: 'Send' });
    await user.click(submitButton);

    // Verify button is disabled during loading
    expect(submitButton).toBeDisabled();

    // Wait for response and verify button is enabled again (after typing new text)
    await waitFor(() => {
      expect(screen.getByText('Test response')).toBeInTheDocument();
    });
    
    // Type new text to enable the button
    await user.type(input, 'Another query');
    expect(submitButton).not.toBeDisabled();
  });

  /**
   * Test that input is disabled while loading
   */
  it('should disable input field while loading', async () => {
    // Mock a delayed response
    axios.post.mockImplementation(() => 
      new Promise((resolve) => 
        setTimeout(() => resolve({ data: { answer: 'Test response', rejected: false } }), 100)
      )
    );

    const user = userEvent.setup();
    render(<ChatInterface />);

    // Submit a query
    const input = screen.getByPlaceholderText('Ask a question about your ERP data...');
    await user.type(input, 'Which products have the most orders?');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    // Verify input is disabled during loading
    expect(input).toBeDisabled();

    // Wait for response
    await waitFor(() => {
      expect(input).not.toBeDisabled();
    });
  });

  /**
   * Test that submit button is disabled when input is empty
   */
  it('should disable submit button when input is empty', () => {
    render(<ChatInterface />);

    const submitButton = screen.getByRole('button', { name: 'Send' });
    
    // Button should be disabled when input is empty
    expect(submitButton).toBeDisabled();
  });

  /**
   * Test that submit button is enabled when input has text
   */
  it('should enable submit button when input has text', async () => {
    const user = userEvent.setup();
    render(<ChatInterface />);

    const input = screen.getByPlaceholderText('Ask a question about your ERP data...');
    const submitButton = screen.getByRole('button', { name: 'Send' });
    
    // Initially disabled
    expect(submitButton).toBeDisabled();

    // Type text
    await user.type(input, 'Test query');

    // Button should be enabled
    expect(submitButton).not.toBeDisabled();
  });

  /**
   * Test that empty or whitespace-only queries are not submitted
   */
  it('should not submit empty or whitespace-only queries', async () => {
    const user = userEvent.setup();
    render(<ChatInterface />);

    const input = screen.getByPlaceholderText('Ask a question about your ERP data...');
    
    // Try to submit with only whitespace
    await user.type(input, '   ');
    
    const submitButton = screen.getByRole('button', { name: 'Send' });
    
    // Button should still be disabled
    expect(submitButton).toBeDisabled();

    // Verify no API call was made
    expect(axios.post).not.toHaveBeenCalled();
  });

  /**
   * Test that rejected queries are displayed with rejected styling
   */
  it('should display rejected queries with rejected styling', async () => {
    axios.post.mockResolvedValueOnce({
      data: { 
        answer: 'This system is designed to answer questions related to the provided dataset only.',
        rejected: true 
      }
    });

    const user = userEvent.setup();
    render(<ChatInterface />);

    // Submit an off-topic query
    const input = screen.getByPlaceholderText('Ask a question about your ERP data...');
    await user.type(input, 'What is the weather today?');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    // Verify rejected message is displayed
    await waitFor(() => {
      expect(screen.getByText('This system is designed to answer questions related to the provided dataset only.')).toBeInTheDocument();
    });

    // Verify the message has the rejected class (check parent element)
    const messageElement = screen.getByText('This system is designed to answer questions related to the provided dataset only.').closest('.chat-message');
    expect(messageElement).toHaveClass('rejected');
  });

  /**
   * Test that multiple messages are rendered in correct order
   */
  it('should render multiple messages in correct order', async () => {
    axios.post
      .mockResolvedValueOnce({
        data: { answer: 'First response', rejected: false }
      })
      .mockResolvedValueOnce({
        data: { answer: 'Second response', rejected: false }
      });

    const user = userEvent.setup();
    render(<ChatInterface />);

    const input = screen.getByPlaceholderText('Ask a question about your ERP data...');

    // First query
    await user.type(input, 'First query');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    await waitFor(() => {
      expect(screen.getByText('First response')).toBeInTheDocument();
    });

    // Second query
    await user.type(input, 'Second query');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    await waitFor(() => {
      expect(screen.getByText('Second response')).toBeInTheDocument();
    });

    // Verify all messages are present
    expect(screen.getByText('First query')).toBeInTheDocument();
    expect(screen.getByText('First response')).toBeInTheDocument();
    expect(screen.getByText('Second query')).toBeInTheDocument();
    expect(screen.getByText('Second response')).toBeInTheDocument();
  });

  /**
   * Test that form submission works with Enter key
   */
  it('should submit query when Enter key is pressed', async () => {
    axios.post.mockResolvedValueOnce({
      data: { answer: 'Test response', rejected: false }
    });

    const user = userEvent.setup();
    render(<ChatInterface />);

    const input = screen.getByPlaceholderText('Ask a question about your ERP data...');
    await user.type(input, 'Test query{Enter}');

    // Verify API call was made
    await waitFor(() => {
      expect(axios.post).toHaveBeenCalledWith(
        'http://localhost:8000/api/chat',
        {
          query: 'Test query',
          history: []
        }
      );
    });
  });
});
