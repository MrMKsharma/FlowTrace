"""
JSONL Data Ingestion Module
Loads SAP Order-to-Cash data from JSONL files into SQLite database
Handles nested objects by flattening them with underscore notation
"""
import os
import sqlite3
import logging
import json
from pathlib import Path
import pandas as pd

logger = logging.getLogger(__name__)

# Database configuration
DB_PATH = "erp_data.db"
DATA_DIR = "../data"  # Data directory is in workspace root


def flatten_dict(d, parent_key='', sep='_'):
    """
    Recursively flatten a nested dictionary.
    
    Args:
        d: Dictionary to flatten
        parent_key: Prefix for nested keys
        sep: Separator between parent and child keys
    
    Returns:
        Flattened dictionary
    """
    items = []
    for k, v in d.items():
        new_key = f"{parent_key}{sep}{k}" if parent_key else k
        if isinstance(v, dict):
            items.extend(flatten_dict(v, new_key, sep=sep).items())
        else:
            # Convert to string for consistency
            items.append((new_key, v))
    return dict(items)


def load_jsonl_file(jsonl_path):
    """
    Load a JSONL file and return a pandas DataFrame with flattened nested objects.
    
    Args:
        jsonl_path: Path to the JSONL file
    
    Returns:
        pandas DataFrame with flattened data
    """
    records = []
    
    with open(jsonl_path, 'r', encoding='utf-8') as f:
        for line in f:
            line = line.strip()
            if line:
                try:
                    record = json.loads(line)
                    # Flatten nested objects
                    flattened = flatten_dict(record)
                    records.append(flattened)
                except json.JSONDecodeError as e:
                    logger.warning(f"Skipping invalid JSON line in {jsonl_path}: {e}")
                    continue
    
    if not records:
        return pd.DataFrame()
    
    return pd.DataFrame(records)


def get_db_connection():
    """Create and return a database connection with foreign key support enabled"""
    conn = sqlite3.connect(DB_PATH)
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def infer_schema_from_dataframe(df, table_name):
    """
    Infer SQLite schema from pandas DataFrame dtypes.
    
    Args:
        df: pandas DataFrame
        table_name: Name of the table
    
    Returns:
        SQL CREATE TABLE statement
    """
    type_mapping = {
        'int64': 'INTEGER',
        'float64': 'REAL',
        'object': 'TEXT',
        'bool': 'INTEGER',
        'datetime64[ns]': 'TEXT'
    }
    
    columns = []
    for col in df.columns:
        dtype = str(df[col].dtype)
        sql_type = type_mapping.get(dtype, 'TEXT')
        columns.append(f"{col} {sql_type}")
    
    columns_sql = ",\n            ".join(columns)
    
    return f"""
        CREATE TABLE IF NOT EXISTS {table_name} (
            {columns_sql}
        )
    """


def clear_table(conn, table_name):
    """Clear all data from a table"""
    cursor = conn.cursor()
    # Temporarily disable foreign key constraints
    cursor.execute("PRAGMA foreign_keys = OFF")
    cursor.execute(f"DELETE FROM {table_name}")
    cursor.execute("PRAGMA foreign_keys = ON")
    conn.commit()


def load_jsonl_to_table(conn, table_name, jsonl_path):
    """
    Load data from a JSONL file into a SQLite table
    
    Args:
        conn: SQLite database connection
        table_name: Name of the target table
        jsonl_path: Path to the JSONL file
    
    Returns:
        Number of rows loaded
    """
    try:
        # Read JSONL file
        df = load_jsonl_file(jsonl_path)
        
        if df.empty:
            logger.warning(f"No data found in {jsonl_path}")
            return 0
        
        # Create table with inferred schema
        schema = infer_schema_from_dataframe(df, table_name)
        cursor = conn.cursor()
        cursor.execute(schema)
        conn.commit()
        
        # Load data into SQLite table
        df.to_sql(table_name, conn, if_exists='append', index=False)
        
        row_count = len(df)
        logger.info(f"Loaded {row_count} rows into table '{table_name}' from {jsonl_path}")
        
        return row_count
    
    except Exception as e:
        logger.error(f"Error loading {jsonl_path} into {table_name}: {e}")
        raise


def load_jsonl_data():
    """
    Main function to load all JSONL files from subdirectories in the data directory into SQLite.
    Each subdirectory becomes a table, and JSONL files within are loaded into that table.
    """
    logger.info("Starting JSONL data ingestion...")
    
    # Check if data directory exists
    data_path = Path(DATA_DIR)
    if not data_path.exists():
        logger.warning(f"Data directory '{DATA_DIR}' not found. Creating empty database.")
        # Create database with empty tables
        conn = get_db_connection()
        conn.close()
        return
    
    # Create database connection
    conn = get_db_connection()
    
    try:
        # Find all subdirectories in data directory
        subdirs = [d for d in data_path.iterdir() if d.is_dir()]
        
        if not subdirs:
            logger.warning(f"No subdirectories found in {DATA_DIR}")
            return
        
        total_rows = 0
        table_counts = {}
        
        # Process each subdirectory
        for subdir in sorted(subdirs):
            table_name = subdir.name
            logger.info(f"Processing table: {table_name}")
            
            # Find all JSONL files in this subdirectory
            jsonl_files = list(subdir.glob("*.jsonl"))
            
            if not jsonl_files:
                logger.warning(f"No JSONL files found in {subdir}")
                continue
            
            # Clear existing table data
            cursor = conn.cursor()
            # Temporarily disable foreign keys to allow table drop
            cursor.execute("PRAGMA foreign_keys = OFF")
            cursor.execute(f"DROP TABLE IF EXISTS {table_name}")
            cursor.execute("PRAGMA foreign_keys = ON")
            conn.commit()
            
            # Load all JSONL files for this table
            table_row_count = 0
            for jsonl_file in jsonl_files:
                row_count = load_jsonl_to_table(conn, table_name, jsonl_file)
                table_row_count += row_count
                total_rows += row_count
            
            table_counts[table_name] = table_row_count
        
        conn.commit()
        logger.info(f"Data ingestion completed. Total rows loaded: {total_rows}")
        
        # Log row counts for each table
        logger.info("=== Table Row Counts ===")
        for table_name, count in sorted(table_counts.items()):
            logger.info(f"  {table_name}: {count} rows")
        
    except Exception as e:
        conn.rollback()
        logger.error(f"Data ingestion failed: {e}")
        raise
    
    finally:
        conn.close()


if __name__ == "__main__":
    # For testing purposes
    logging.basicConfig(level=logging.INFO)
    load_jsonl_data()
