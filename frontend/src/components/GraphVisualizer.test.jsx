import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axios from 'axios';
import GraphVisualizer from './GraphVisualizer';

// Mock axios
vi.mock('axios');

// Mock react-force-graph-2d
vi.mock('react-force-graph-2d', () => ({
  default: vi.fn(({ graphData, onNodeClick, nodeColor }) => {
    return (
      <div data-testid="force-graph-mock">
        <div data-testid="graph-nodes">
          {graphData.nodes.map((node) => (
            <div
              key={node.id}
              data-testid={`node-${node.id}`}
              data-node-type={node.type}
              data-node-color={nodeColor(node)}
              onClick={() => onNodeClick(node)}
              style={{ cursor: 'pointer' }}
            >
              {node.type}: {node.id}
            </div>
          ))}
        </div>
      </div>
    );
  }),
}));

describe('GraphVisualizer Component', () => {
  const mockGraphData = {
    nodes: [
      { id: 1, type: 'Order', order_id: 1, customer_id: 101, total: 250.00 },
      { id: 2, type: 'Customer', customer_id: 101, name: 'Acme Corp' },
      { id: 3, type: 'Product', product_id: 201, name: 'Widget A', price: 50.00 },
    ],
    edges: [
      { source: 1, target: 2 },
      { source: 1, target: 3 },
    ],
  };

  const mockNeighborsData = {
    neighbors: [
      { id: 4, type: 'Delivery', delivery_id: 301, order_id: 1, status: 'shipped' },
      { id: 5, type: 'Invoice', invoice_id: 401, order_id: 1, amount: 250.00 },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  /**
   * **Validates: Requirements 3.2**
   * Test that the component renders the graph with mock data
   */
  it('should render graph with mock data', async () => {
    axios.get.mockResolvedValueOnce({ data: mockGraphData });

    render(<GraphVisualizer />);

    // Wait for loading to complete
    await waitFor(() => {
      expect(screen.queryByText('Loading graph...')).not.toBeInTheDocument();
    });

    // Verify graph is rendered
    expect(screen.getByTestId('force-graph-mock')).toBeInTheDocument();

    // Verify all nodes are rendered
    expect(screen.getByTestId('node-1')).toBeInTheDocument();
    expect(screen.getByTestId('node-2')).toBeInTheDocument();
    expect(screen.getByTestId('node-3')).toBeInTheDocument();

    // Verify node types are correct
    expect(screen.getByTestId('node-1')).toHaveAttribute('data-node-type', 'Order');
    expect(screen.getByTestId('node-2')).toHaveAttribute('data-node-type', 'Customer');
    expect(screen.getByTestId('node-3')).toHaveAttribute('data-node-type', 'Product');
  });

  /**
   * **Validates: Requirements 3.2**
   * Test that distinct colors are assigned to each entity type
   */
  it('should assign distinct colors to each entity type', async () => {
    axios.get.mockResolvedValueOnce({ data: mockGraphData });

    render(<GraphVisualizer />);

    await waitFor(() => {
      expect(screen.queryByText('Loading graph...')).not.toBeInTheDocument();
    });

    // Verify each node type has a distinct color
    const orderNode = screen.getByTestId('node-1');
    const customerNode = screen.getByTestId('node-2');
    const productNode = screen.getByTestId('node-3');

    const orderColor = orderNode.getAttribute('data-node-color');
    const customerColor = customerNode.getAttribute('data-node-color');
    const productColor = productNode.getAttribute('data-node-color');

    // Colors should be different for different types
    expect(orderColor).not.toBe(customerColor);
    expect(orderColor).not.toBe(productColor);
    expect(customerColor).not.toBe(productColor);

    // Colors should match expected entity colors
    expect(orderColor).toBe('#3b82f6'); // Order: blue
    expect(customerColor).toBe('#f59e0b'); // Customer: amber
    expect(productColor).toBe('#10b981'); // Product: green
  });

  /**
   * **Validates: Requirements 3.4**
   * Test that clicking a node displays a sidebar with node attributes
   */
  it('should display sidebar with node attributes when node is clicked', async () => {
    axios.get.mockResolvedValueOnce({ data: mockGraphData });
    axios.get.mockResolvedValueOnce({ data: mockNeighborsData });

    const user = userEvent.setup();
    render(<GraphVisualizer />);

    await waitFor(() => {
      expect(screen.queryByText('Loading graph...')).not.toBeInTheDocument();
    });

    // Click on the Order node
    const orderNode = screen.getByTestId('node-1');
    await user.click(orderNode);

    // Wait for sidebar to appear
    await waitFor(() => {
      expect(screen.getByText('Node Details')).toBeInTheDocument();
    });

    // Verify sidebar shows node type (use getAllByText since "Order" appears in both graph and sidebar)
    const orderTexts = screen.getAllByText('Order');
    expect(orderTexts.length).toBeGreaterThan(0);

    // Verify sidebar shows node attributes (check for attribute labels)
    expect(screen.getByText('id')).toBeInTheDocument();
    expect(screen.getByText('order_id')).toBeInTheDocument();
    expect(screen.getByText('customer_id')).toBeInTheDocument();
    expect(screen.getByText('total')).toBeInTheDocument();
    
    // Verify attribute values are present (use getAllByText for values that appear multiple times)
    const idValues = screen.getAllByText('1');
    expect(idValues.length).toBeGreaterThan(0);
    expect(screen.getByText('101')).toBeInTheDocument();
    expect(screen.getByText('250')).toBeInTheDocument();
  });

  /**
   * **Validates: Requirements 3.5**
   * Test that clicking a node makes a GET request to load neighbors
   */
  it('should load neighbors when node is clicked', async () => {
    axios.get.mockResolvedValueOnce({ data: mockGraphData });
    
    // Delay the neighbors response to allow checking loading state
    axios.get.mockImplementationOnce(() => 
      new Promise((resolve) => 
        setTimeout(() => resolve({ data: mockNeighborsData }), 100)
      )
    );

    const user = userEvent.setup();
    render(<GraphVisualizer />);

    await waitFor(() => {
      expect(screen.queryByText('Loading graph...')).not.toBeInTheDocument();
    });

    // Click on the Order node
    const orderNode = screen.getByTestId('node-1');
    await user.click(orderNode);

    // Verify API call was made to fetch neighbors
    await waitFor(() => {
      expect(axios.get).toHaveBeenCalledWith('http://localhost:8000/api/graph/neighbors/1');
    });

    // Wait for neighbors to load
    await waitFor(() => {
      expect(screen.getByTestId('node-4')).toBeInTheDocument();
      expect(screen.getByTestId('node-5')).toBeInTheDocument();
    });

    // Verify neighbor node types
    expect(screen.getByTestId('node-4')).toHaveAttribute('data-node-type', 'Delivery');
    expect(screen.getByTestId('node-5')).toHaveAttribute('data-node-type', 'Invoice');
  });

  /**
   * Test that sidebar can be closed
   */
  it('should close sidebar when close button is clicked', async () => {
    axios.get.mockResolvedValueOnce({ data: mockGraphData });
    axios.get.mockResolvedValueOnce({ data: mockNeighborsData });

    const user = userEvent.setup();
    render(<GraphVisualizer />);

    await waitFor(() => {
      expect(screen.queryByText('Loading graph...')).not.toBeInTheDocument();
    });

    // Click on a node to open sidebar
    const orderNode = screen.getByTestId('node-1');
    await user.click(orderNode);

    await waitFor(() => {
      expect(screen.getByText('Node Details')).toBeInTheDocument();
    });

    // Click close button
    const closeButton = screen.getByText('×');
    await user.click(closeButton);

    // Verify sidebar is closed
    await waitFor(() => {
      expect(screen.queryByText('Node Details')).not.toBeInTheDocument();
    });
  });

  /**
   * Test error handling when graph data fetch fails
   */
  it('should display error message when graph data fetch fails', async () => {
    axios.get.mockRejectedValueOnce(new Error('Network error'));

    render(<GraphVisualizer />);

    await waitFor(() => {
      expect(screen.getByText(/Error:/)).toBeInTheDocument();
      expect(screen.getByText(/Network error/)).toBeInTheDocument();
    });
  });

  /**
   * Test loading state
   */
  it('should display loading state while fetching graph data', () => {
    axios.get.mockImplementation(() => new Promise(() => {})); // Never resolves

    render(<GraphVisualizer />);

    expect(screen.getByText('Loading graph...')).toBeInTheDocument();
  });

  /**
   * Test that API is called with correct endpoint on mount
   */
  it('should fetch graph data from correct endpoint on mount', async () => {
    axios.get.mockResolvedValueOnce({ data: mockGraphData });

    render(<GraphVisualizer />);

    await waitFor(() => {
      expect(axios.get).toHaveBeenCalledWith('http://localhost:8000/api/graph');
    });
  });

  /**
   * Test that neighbor nodes are not duplicated if they already exist
   */
  it('should not duplicate nodes when loading neighbors', async () => {
    const graphWithExistingNeighbor = {
      nodes: [
        { id: 1, type: 'Order', order_id: 1 },
        { id: 4, type: 'Delivery', delivery_id: 301 }, // Already exists
      ],
      edges: [{ source: 1, target: 4 }],
    };

    axios.get.mockResolvedValueOnce({ data: graphWithExistingNeighbor });
    axios.get.mockResolvedValueOnce({ data: mockNeighborsData });

    const user = userEvent.setup();
    render(<GraphVisualizer />);

    await waitFor(() => {
      expect(screen.queryByText('Loading graph...')).not.toBeInTheDocument();
    });

    // Click on the Order node
    const orderNode = screen.getByTestId('node-1');
    await user.click(orderNode);

    await waitFor(() => {
      expect(axios.get).toHaveBeenCalledWith('http://localhost:8000/api/graph/neighbors/1');
    });

    // Wait for neighbors to load
    await waitFor(() => {
      expect(screen.queryByText('Loading neighbors...')).not.toBeInTheDocument();
    });

    // Verify node 4 appears only once (not duplicated)
    const deliveryNodes = screen.getAllByTestId('node-4');
    expect(deliveryNodes).toHaveLength(1);

    // Verify new neighbor (node 5) is added
    expect(screen.getByTestId('node-5')).toBeInTheDocument();
  });
});
