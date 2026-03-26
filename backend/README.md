# ERP Graph Query System - Backend

FastAPI backend for the ERP Graph Query System that handles CSV data ingestion, graph construction, and LLM-powered natural language querying.

## Setup

1. Install dependencies:
```bash
pip install -r requirements.txt
```

2. Create a `.env` file with your Google Gemini API key:
```bash
cp .env.example .env
# Edit .env and add your GEMINI_API_KEY
```

3. Ensure CSV data files are in the `../data/` directory with the following files:
   - customers.csv
   - products.csv
   - orders.csv
   - order_items.csv
   - deliveries.csv
   - invoices.csv
   - payments.csv

## Running the Server

Start the development server:
```bash
python -m uvicorn main:app --reload --port 8000
```

The server will:
1. Load CSV data from the `../data/` directory
2. Create SQLite database with all tables
3. Preserve foreign key relationships
4. Log row counts for each table
5. Start accepting API requests

## API Endpoints

- `GET /` - Health check
- `GET /health` - Detailed health status

## Data Ingestion

The `data_loader.py` module handles CSV data ingestion:
- Reads CSV files from the data directory
- Creates SQLite tables with proper schema
- Loads data in dependency order to preserve foreign key relationships
- Logs row counts for verification

Tables are loaded in this order:
1. customers
2. products
3. orders
4. order_items
5. deliveries
6. invoices
7. payments

## Database

The system uses SQLite (`erp_data.db`) with the following tables:
- **customers**: Customer information
- **products**: Product catalog
- **orders**: Sales orders
- **order_items**: Line items for orders
- **deliveries**: Delivery records
- **invoices**: Billing documents
- **payments**: Payment transactions

Foreign key constraints are enabled to maintain referential integrity.
