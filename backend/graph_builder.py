"""
NetworkX Graph Builder Module
Constructs a directed graph from SQLite ERP data
"""
import sqlite3
import logging
import networkx as nx
from typing import Dict, List, Tuple

logger = logging.getLogger(__name__)

# Database configuration
DB_PATH = "erp_data.db"

# Table names in the database (SAP Order-to-Cash tables)
TABLES = [
    "sales_order_headers",
    "sales_order_items",
    "outbound_delivery_headers",
    "outbound_delivery_items",
    "billing_document_headers",
    "billing_document_items",
    "business_partners",
    "products"
]

# Foreign key relationships for SAP Order-to-Cash process
# Format: (source_table, source_fk_column, target_table, target_pk_column)
FOREIGN_KEY_RELATIONSHIPS = [
    # Sales Order Items -> Sales Order Headers
    ("sales_order_items", "salesOrder", "sales_order_headers", "salesOrder"),
    
    # Sales Order Items -> Products (material)
    ("sales_order_items", "material", "products", "product"),
    
    # Sales Order Headers -> Business Partners (soldToParty)
    ("sales_order_headers", "soldToParty", "business_partners", "businessPartner"),
    
    # Outbound Delivery Items -> Outbound Delivery Headers
    ("outbound_delivery_items", "deliveryDocument", "outbound_delivery_headers", "deliveryDocument"),
    
    # Outbound Delivery Items -> Sales Orders (referenceSdDocument)
    ("outbound_delivery_items", "referenceSdDocument", "sales_order_headers", "salesOrder"),
    
    # Billing Document Items -> Billing Document Headers
    ("billing_document_items", "billingDocument", "billing_document_headers", "billingDocument"),
    
    # Billing Document Items -> Outbound Deliveries (referenceSdDocument)
    ("billing_document_items", "referenceSdDocument", "outbound_delivery_headers", "deliveryDocument"),
    
    # Billing Document Items -> Products (material)
    ("billing_document_items", "material", "products", "product"),
    
    # Billing Document Headers -> Business Partners (soldToParty)
    ("billing_document_headers", "soldToParty", "business_partners", "businessPartner"),
]


def get_db_connection():
    """Create and return a database connection"""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row  # Enable column access by name
    return conn


def build_graph() -> nx.DiGraph:
    """
    Build a directed graph from SQLite ERP data
    
    Returns:
        NetworkX DiGraph with nodes for each entity row and edges for foreign key relationships
    """
    logger.info("Building graph from SQLite data...")
    
    graph = nx.DiGraph()
    conn = get_db_connection()
    cursor = conn.cursor()
    
    try:
        # Step 1: Create nodes for each entity row
        node_count = 0
        for table_name in TABLES:
            cursor.execute(f"SELECT * FROM {table_name}")
            rows = cursor.fetchall()
            
            for row in rows:
                # Convert row to dictionary
                row_dict = dict(row)
                
                # Determine primary key column based on table name
                pk_column_map = {
                    "sales_order_headers": "salesOrder",
                    "sales_order_items": ("salesOrder", "salesOrderItem"),  # Composite key
                    "outbound_delivery_headers": "deliveryDocument",
                    "outbound_delivery_items": ("deliveryDocument", "deliveryDocumentItem"),  # Composite key
                    "billing_document_headers": "billingDocument",
                    "billing_document_items": ("billingDocument", "billingDocumentItem"),  # Composite key
                    "business_partners": "businessPartner",
                    "products": "product"
                }
                pk_column = pk_column_map[table_name]
                
                # Create unique node ID
                if isinstance(pk_column, tuple):
                    # Composite key
                    pk_values = [str(row_dict[col]) for col in pk_column]
                    node_id = f"{table_name}:{':'.join(pk_values)}"
                else:
                    # Single key
                    node_id = f"{table_name}:{row_dict[pk_column]}"
                
                # Add node with type attribute and all column values as attributes
                graph.add_node(
                    node_id,
                    type=table_name,
                    **row_dict
                )
                node_count += 1
            
            logger.info(f"Added {len(rows)} nodes from table '{table_name}'")
        
        logger.info(f"Total nodes created: {node_count}")
        
        # Step 2: Create directed edges based on foreign key relationships
        edge_count = 0
        for source_table, source_fk_column, target_table, target_pk_column in FOREIGN_KEY_RELATIONSHIPS:
            cursor.execute(f"SELECT * FROM {source_table}")
            rows = cursor.fetchall()
            
            # Determine primary key for source table
            pk_column_map = {
                "sales_order_headers": "salesOrder",
                "sales_order_items": ("salesOrder", "salesOrderItem"),
                "outbound_delivery_headers": "deliveryDocument",
                "outbound_delivery_items": ("deliveryDocument", "deliveryDocumentItem"),
                "billing_document_headers": "billingDocument",
                "billing_document_items": ("billingDocument", "billingDocumentItem"),
                "business_partners": "businessPartner",
                "products": "product"
            }
            
            for row in rows:
                row_dict = dict(row)
                
                # Get source node ID
                source_pk_column = pk_column_map[source_table]
                if isinstance(source_pk_column, tuple):
                    pk_values = [str(row_dict[col]) for col in source_pk_column]
                    source_node_id = f"{source_table}:{':'.join(pk_values)}"
                else:
                    source_node_id = f"{source_table}:{row_dict[source_pk_column]}"
                
                # Get foreign key value
                fk_value = row_dict.get(source_fk_column)
                
                if fk_value is not None and fk_value != "":
                    # Create target node ID
                    target_node_id = f"{target_table}:{fk_value}"
                    
                    # Add directed edge from source to target
                    if graph.has_node(source_node_id) and graph.has_node(target_node_id):
                        graph.add_edge(source_node_id, target_node_id)
                        edge_count += 1
            
            logger.info(f"Added edges for relationship: {source_table}.{source_fk_column} -> {target_table}.{target_pk_column}")
        
        logger.info(f"Total edges created: {edge_count}")
        logger.info(f"Graph construction completed: {graph.number_of_nodes()} nodes, {graph.number_of_edges()} edges")
        
        return graph
    
    except Exception as e:
        logger.error(f"Error building graph: {e}")
        raise
    
    finally:
        conn.close()


def get_graph_stats(graph: nx.DiGraph) -> Dict:
    """
    Get statistics about the graph
    
    Args:
        graph: NetworkX DiGraph
    
    Returns:
        Dictionary with graph statistics
    """
    stats = {
        "total_nodes": graph.number_of_nodes(),
        "total_edges": graph.number_of_edges(),
        "nodes_by_type": {}
    }
    
    # Count nodes by type
    for node_id, node_data in graph.nodes(data=True):
        node_type = node_data.get("type", "unknown")
        stats["nodes_by_type"][node_type] = stats["nodes_by_type"].get(node_type, 0) + 1
    
    return stats


if __name__ == "__main__":
    # For testing purposes
    logging.basicConfig(level=logging.INFO)
    
    graph = build_graph()
    stats = get_graph_stats(graph)
    
    print("\n=== Graph Statistics ===")
    print(f"Total nodes: {stats['total_nodes']}")
    print(f"Total edges: {stats['total_edges']}")
    print("\nNodes by type:")
    for node_type, count in stats['nodes_by_type'].items():
        print(f"  {node_type}: {count}")
