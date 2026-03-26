import React, { useEffect, useRef, useState } from 'react';
import ForceGraph2D from 'react-force-graph-2d';
import { apiClient } from '../api/config';

const GraphVisualizer = () => {
  const [graphData, setGraphData] = useState({ nodes: [], links: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedNode, setSelectedNode] = useState(null);
  const [highlightNodes, setHighlightNodes] = useState(new Set());
  const [highlightLinks, setHighlightLinks] = useState(new Set());
  const [neighborsList, setNeighborsList] = useState([]);
  const [loadingNeighbors, setLoadingNeighbors] = useState(false);
  const [hoveredNode, setHoveredNode] = useState(null);
  const graphRef = useRef();

  // Define distinct colors for each entity type (SAP tables) with friendly names
  const entityColorMap = {
    sales_order_headers: { color: '#3b82f6', label: 'Sales Orders' },
    sales_order_items: { color: '#8b5cf6', label: 'Sales Order Items' },
    products: { color: '#10b981', label: 'Products' },
    business_partners: { color: '#f59e0b', label: 'Business Partners' },
    outbound_delivery_headers: { color: '#ef4444', label: 'Deliveries' },
    outbound_delivery_items: { color: '#ec4899', label: 'Delivery Items' },
    billing_document_headers: { color: '#06b6d4', label: 'Billing Documents' },
    billing_document_items: { color: '#14b8a6', label: 'Billing Items' },
    payments_accounts_receivable: { color: '#a855f7', label: 'Payments' },
    journal_entry_items_accounts_receivable: { color: '#ec4899', label: 'Journal Entries' },
    default: { color: '#6b7280', label: 'Other' }
  };

  useEffect(() => {
    const fetchGraphData = async () => {
      try {
        setLoading(true);
        const response = await apiClient.get('/api/graph');
        
        // Transform edges to use 'links' key expected by react-force-graph-2d
        const transformedData = {
          nodes: response.data.nodes,
          links: response.data.edges
        };
        
        setGraphData(transformedData);
        setError(null);
        
        // Zoom to fit after data loads
        setTimeout(() => {
          if (graphRef.current) {
            graphRef.current.zoomToFit(400, 50);
          }
        }, 500);
      } catch (err) {
        console.error('Error fetching graph data:', err);
        setError(err.message || 'Failed to load graph data');
      } finally {
        setLoading(false);
      }
    };

    fetchGraphData();
  }, []);

  const getNodeColor = (node) => {
    const colorInfo = entityColorMap[node.type] || entityColorMap.default;
    return colorInfo.color;
  };

  const getNodeSize = (node) => {
    // Larger nodes for better visibility (6-8px radius minimum)
    const sizeMap = {
      // Header entities - larger
      sales_order_headers: 8,
      billing_document_headers: 8,
      outbound_delivery_headers: 8,
      business_partners: 10, // Most important
      // Item-level entities - smaller
      sales_order_items: 6,
      outbound_delivery_items: 6,
      billing_document_items: 6,
      // Products - medium
      products: 7,
      // Default
      default: 6
    };
    return sizeMap[node.type] || sizeMap.default;
  };

  // Extract primary ID from node for label display
  const getPrimaryId = (node) => {
    // Try to extract the primary identifier from node properties
    if (node.salesOrder) return node.salesOrder;
    if (node.billingDocument) return node.billingDocument;
    if (node.deliveryDocument) return node.deliveryDocument;
    if (node.product) return node.product;
    if (node.businessPartner) return node.businessPartner;
    if (node.material) return node.material;
    
    // Fallback: extract from node ID (format: "table:id")
    const parts = node.id.split(':');
    return parts.length > 1 ? parts[parts.length - 1] : node.id;
  };

  // Get unique entity types present in the graph for legend
  const getUniqueEntityTypes = () => {
    const types = new Set();
    graphData.nodes.forEach(node => {
      if (node.type) types.add(node.type);
    });
    return Array.from(types).sort();
  };

  const handleNodeClick = async (node) => {
    setSelectedNode(node);
    setLoadingNeighbors(true);

    // Find all direct neighbors and connected links
    const neighbors = new Set();
    const connectedLinks = new Set();
    
    graphData.links.forEach(link => {
      const sourceId = typeof link.source === 'object' ? link.source.id : link.source;
      const targetId = typeof link.target === 'object' ? link.target.id : link.target;
      
      if (sourceId === node.id) {
        neighbors.add(targetId);
        connectedLinks.add(`${sourceId}-${targetId}`);
      }
      if (targetId === node.id) {
        neighbors.add(sourceId);
        connectedLinks.add(`${sourceId}-${targetId}`);
      }
    });
    
    // Add the selected node itself to highlights
    neighbors.add(node.id);
    
    setHighlightNodes(neighbors);
    setHighlightLinks(connectedLinks);
    
    // Build neighbors list for sidebar
    const neighborNodes = graphData.nodes.filter(n => neighbors.has(n.id) && n.id !== node.id);
    setNeighborsList(neighborNodes);

    try {
      const response = await apiClient.get(`/api/graph/neighbors/${node.id}`);
      const neighborsData = response.data;

      // Merge neighbors into existing graph data (avoid duplicates)
      setGraphData((prevData) => {
        const existingNodeIds = new Set(prevData.nodes.map(n => n.id));
        const newNodes = neighborsData.neighbors.filter(n => !existingNodeIds.has(n.id));
        
        // Create edges between the clicked node and its neighbors
        const newLinks = [];
        neighborsData.neighbors.forEach(neighbor => {
          // Check if edge already exists in either direction
          const edgeKey1 = `${node.id}-${neighbor.id}`;
          const edgeKey2 = `${neighbor.id}-${node.id}`;
          const existingEdgeKeys = new Set(
            prevData.links.map(e => `${e.source.id || e.source}-${e.target.id || e.target}`)
          );
          
          if (!existingEdgeKeys.has(edgeKey1) && !existingEdgeKeys.has(edgeKey2)) {
            // Add edge from neighbor to clicked node (most common pattern in the graph)
            newLinks.push({
              source: neighbor.id,
              target: node.id
            });
          }
        });

        return {
          nodes: [...prevData.nodes, ...newNodes],
          links: [...prevData.links, ...newLinks]
        };
      });
    } catch (err) {
      console.error('Error fetching neighbors:', err);
    } finally {
      setLoadingNeighbors(false);
    }
  };

  const handleBackgroundClick = () => {
    // Clear selection and restore all nodes/edges to full opacity
    setSelectedNode(null);
    setHighlightNodes(new Set());
    setHighlightLinks(new Set());
    setNeighborsList([]);
  };

  if (loading) {
    return (
      <div className="graph-panel">
        <div style={{ padding: '20px', color: '#888' }}>
          Loading graph...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="graph-panel">
        <div style={{ padding: '20px', color: '#ef4444' }}>
          Error: {error}
        </div>
      </div>
    );
  }

  return (
    <div className="graph-panel" style={{ position: 'relative' }}>
      {/* Legend in top-left corner */}
      <div style={{
        position: 'absolute',
        top: '20px',
        left: '20px',
        backgroundColor: 'rgba(42, 42, 42, 0.95)',
        border: '1px solid #444',
        borderRadius: '8px',
        padding: '15px',
        color: '#fff',
        fontSize: '14px',
        zIndex: 1000,
        maxWidth: '250px',
        boxShadow: '0 4px 6px rgba(0, 0, 0, 0.3)'
      }}>
        <div style={{ fontWeight: 'bold', marginBottom: '10px', fontSize: '16px' }}>
          Entity Types
        </div>
        {getUniqueEntityTypes().map(type => {
          const colorInfo = entityColorMap[type] || entityColorMap.default;
          return (
            <div key={type} style={{ display: 'flex', alignItems: 'center', marginBottom: '8px' }}>
              <div style={{
                width: '16px',
                height: '16px',
                borderRadius: '50%',
                backgroundColor: colorInfo.color,
                marginRight: '10px',
                flexShrink: 0
              }} />
              <div style={{ fontSize: '13px', lineHeight: '1.2' }}>
                {colorInfo.label}
              </div>
            </div>
          );
        })}
        
        {/* Node and edge count summary */}
        <div style={{
          marginTop: '15px',
          paddingTop: '15px',
          borderTop: '1px solid #444',
          fontSize: '12px',
          color: '#888',
          textAlign: 'center'
        }}>
          {graphData.nodes.length} nodes · {graphData.links.length} edges
        </div>
      </div>

      {/* Force-directed graph */}
      <ForceGraph2D
        ref={graphRef}
        graphData={graphData}
        nodeColor={getNodeColor}
        nodeVal={getNodeSize}
        nodeLabel={(node) => {
          const primaryId = getPrimaryId(node);
          const colorInfo = entityColorMap[node.type] || entityColorMap.default;
          return `${colorInfo.label}: ${primaryId}`;
        }}
        onNodeClick={handleNodeClick}
        onBackgroundClick={handleBackgroundClick}
        onNodeHover={(node) => setHoveredNode(node)}
        nodeCanvasObjectMode={() => 'before'}
        nodeCanvasObject={(node, ctx, globalScale) => {
          const size = getNodeSize(node);
          const color = getNodeColor(node);
          
          // Determine opacity based on selection
          const isHighlighted = highlightNodes.size === 0 || highlightNodes.has(node.id);
          const opacity = isHighlighted ? 1.0 : 0.15;
          
          // Draw glow effect (slightly larger circle behind)
          ctx.globalAlpha = opacity * 0.3;
          ctx.beginPath();
          ctx.arc(node.x, node.y, size + 3, 0, 2 * Math.PI);
          ctx.fillStyle = color;
          ctx.fill();
          
          // Draw filled circle with opacity
          ctx.globalAlpha = opacity;
          ctx.beginPath();
          ctx.arc(node.x, node.y, size, 0, 2 * Math.PI);
          ctx.fillStyle = color;
          ctx.fill();
          
          // Draw bright colored stroke ring for visibility
          ctx.strokeStyle = color;
          ctx.lineWidth = 2.5 / globalScale;
          ctx.stroke();
          ctx.globalAlpha = 1.0; // Reset alpha
          
          // Add white border for selected node
          if (selectedNode && selectedNode.id === node.id) {
            ctx.beginPath();
            ctx.arc(node.x, node.y, size + 2 / globalScale, 0, 2 * Math.PI);
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 3 / globalScale;
            ctx.stroke();
          }
          
          // Show primary ID label on hover
          if (hoveredNode && hoveredNode.id === node.id) {
            const label = getPrimaryId(node);
            const fontSize = 14 / globalScale;
            ctx.font = `bold ${fontSize}px Sans-Serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            
            // Measure text for background
            const textWidth = ctx.measureText(label).width;
            const padding = 6 / globalScale;
            const bgHeight = fontSize + padding * 2;
            const bgY = node.y + size + 8 / globalScale;
            
            // Draw background rectangle with rounded corners
            ctx.fillStyle = 'rgba(0, 0, 0, 0.9)';
            ctx.fillRect(
              node.x - textWidth / 2 - padding,
              bgY,
              textWidth + padding * 2,
              bgHeight
            );
            
            // Draw label text
            ctx.fillStyle = '#fff';
            ctx.fillText(label, node.x, bgY + bgHeight / 2);
          }
        }}
        // Edge styling - visible and clear
        linkDirectionalArrowLength={4}
        linkDirectionalArrowRelPos={1}
        linkColor={(link) => {
          const sourceId = typeof link.source === 'object' ? link.source.id : link.source;
          const targetId = typeof link.target === 'object' ? link.target.id : link.target;
          const linkId = `${sourceId}-${targetId}`;
          
          // Default: light gray semi-transparent
          // Highlighted: bright white
          // Dimmed: very faint
          if (highlightLinks.size === 0) {
            return 'rgba(148, 163, 184, 0.4)'; // Default visible
          }
          return highlightLinks.has(linkId) ? 'rgba(255, 255, 255, 1.0)' : 'rgba(255, 255, 255, 0.05)';
        }}
        linkWidth={(link) => {
          const sourceId = typeof link.source === 'object' ? link.source.id : link.source;
          const targetId = typeof link.target === 'object' ? link.target.id : link.target;
          const linkId = `${sourceId}-${targetId}`;
          
          // Default: 1.5px, Highlighted: 3px
          if (highlightLinks.size === 0) {
            return 1.5;
          }
          return highlightLinks.has(linkId) ? 3 : 1.5;
        }}
        // Physics settings - better node spacing
        d3Force="link"
        d3AlphaDecay={0.02}
        d3VelocityDecay={0.3}
        linkDistance={60}
        chargeStrength={-120}
        // Display settings
        backgroundColor="#1a1a1a"
        width={window.innerWidth * 0.5}
        height={window.innerHeight}
        cooldownTicks={100}
        onEngineStop={() => {
          // Zoom to fit after physics settle
          setTimeout(() => {
            graphRef.current?.zoomToFit(400, 50);
          }, 100);
        }}
      />
      
      {/* Sidebar panel for selected node */}
      {selectedNode && (
        <div style={{
          position: 'absolute',
          top: 0,
          right: 0,
          width: '320px',
          height: '100%',
          backgroundColor: 'rgba(42, 42, 42, 0.98)',
          borderLeft: '1px solid #444',
          padding: '20px',
          overflowY: 'auto',
          color: '#fff',
          boxShadow: '-4px 0 6px rgba(0, 0, 0, 0.3)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 'bold' }}>Node Details</h3>
            <button
              onClick={() => setSelectedNode(null)}
              style={{
                background: 'none',
                border: 'none',
                color: '#888',
                fontSize: '24px',
                cursor: 'pointer',
                padding: '0 5px',
                lineHeight: '1'
              }}
              title="Close"
            >
              ×
            </button>
          </div>
          
          <div style={{ 
            marginBottom: '15px', 
            paddingBottom: '15px', 
            borderBottom: '1px solid #444' 
          }}>
            <div style={{ 
              display: 'inline-block',
              padding: '6px 12px',
              borderRadius: '4px',
              backgroundColor: getNodeColor(selectedNode),
              color: '#fff',
              fontSize: '14px',
              fontWeight: 'bold'
            }}>
              {(entityColorMap[selectedNode.type] || entityColorMap.default).label}
            </div>
          </div>
          
          {loadingNeighbors && (
            <div style={{ 
              fontSize: '12px', 
              color: '#888', 
              marginBottom: '15px',
              fontStyle: 'italic'
            }}>
              Loading neighbors...
            </div>
          )}
          
          {/* Connections section */}
          {neighborsList.length > 0 && (
            <div style={{ 
              marginBottom: '20px',
              paddingBottom: '20px',
              borderBottom: '1px solid #444'
            }}>
              <div style={{ 
                fontWeight: 'bold', 
                marginBottom: '12px',
                color: '#aaa',
                fontSize: '13px',
                textTransform: 'uppercase',
                letterSpacing: '0.5px'
              }}>
                Connections ({neighborsList.length})
              </div>
              <div style={{ 
                maxHeight: '200px',
                overflowY: 'auto',
                fontSize: '13px'
              }}>
                {neighborsList.map((neighbor, idx) => {
                  const colorInfo = entityColorMap[neighbor.type] || entityColorMap.default;
                  return (
                    <div key={neighbor.id} style={{ 
                      marginBottom: '10px',
                      padding: '8px',
                      backgroundColor: 'rgba(0, 0, 0, 0.3)',
                      borderRadius: '4px',
                      borderLeft: `3px solid ${colorInfo.color}`
                    }}>
                      <div style={{ 
                        color: colorInfo.color,
                        fontSize: '11px',
                        textTransform: 'uppercase',
                        letterSpacing: '0.5px',
                        marginBottom: '4px'
                      }}>
                        {colorInfo.label}
                      </div>
                      <div style={{ 
                        color: '#fff',
                        fontSize: '12px',
                        wordBreak: 'break-word'
                      }}>
                        {getPrimaryId(neighbor)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          
          <div style={{ fontSize: '14px' }}>
            <div style={{ 
              fontWeight: 'bold', 
              marginBottom: '12px',
              color: '#aaa',
              fontSize: '13px',
              textTransform: 'uppercase',
              letterSpacing: '0.5px'
            }}>
              Properties
            </div>
            {Object.entries(selectedNode)
              .filter(([key]) => !['x', 'y', 'vx', 'vy', 'index', 'fx', 'fy'].includes(key))
              .map(([key, value]) => (
                <div key={key} style={{ 
                  marginBottom: '12px',
                  paddingBottom: '12px',
                  borderBottom: '1px solid #333'
                }}>
                  <div style={{ 
                    color: '#888', 
                    fontSize: '11px',
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                    marginBottom: '4px'
                  }}>
                    {key}
                  </div>
                  <div style={{ 
                    wordBreak: 'break-word',
                    color: '#fff',
                    fontSize: '13px',
                    lineHeight: '1.4'
                  }}>
                    {value !== null && value !== undefined ? String(value) : 'N/A'}
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default GraphVisualizer;
