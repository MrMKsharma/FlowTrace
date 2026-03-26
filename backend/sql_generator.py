"""
SQL Generator Module
Converts natural language queries to SQL using LLM
"""
import logging
import re
from llm_client import get_client

logger = logging.getLogger(__name__)

# SAP Order-to-Cash Schema
SAP_SCHEMA = """
-- Sales Orders
CREATE TABLE sales_order_headers (
  salesOrder TEXT PRIMARY KEY,
  salesOrderType TEXT,
  salesOrganization TEXT,
  distributionChannel TEXT,
  organizationDivision TEXT,
  soldToParty TEXT,
  creationDate TEXT,
  createdByUser TEXT,
  lastChangeDateTime TEXT,
  totalNetAmount TEXT,
  overallDeliveryStatus TEXT,
  overallOrdReltdBillgStatus TEXT,
  transactionCurrency TEXT,
  pricingDate TEXT,
  requestedDeliveryDate TEXT,
  headerBillingBlockReason TEXT,
  deliveryBlockReason TEXT,
  incotermsClassification TEXT,
  customerPaymentTerms TEXT
);

CREATE TABLE sales_order_items (
  salesOrder TEXT,
  salesOrderItem TEXT,
  salesOrderItemCategory TEXT,
  material TEXT,
  requestedQuantity TEXT,
  requestedQuantityUnit TEXT,
  transactionCurrency TEXT,
  netAmount TEXT,
  materialGroup TEXT,
  productionPlant TEXT,
  storageLocation TEXT,
  salesDocumentRjcnReason TEXT,
  itemBillingBlockReason TEXT,
  PRIMARY KEY (salesOrder, salesOrderItem),
  FOREIGN KEY (salesOrder) REFERENCES sales_order_headers(salesOrder),
  FOREIGN KEY (material) REFERENCES products(product)
);

-- Outbound Deliveries
CREATE TABLE outbound_delivery_headers (
  deliveryDocument TEXT PRIMARY KEY,
  actualGoodsMovementDate TEXT,
  creationDate TEXT,
  deliveryBlockReason TEXT,
  headerBillingBlockReason TEXT,
  lastChangeDate TEXT,
  overallGoodsMovementStatus TEXT,
  overallPickingStatus TEXT,
  shippingPoint TEXT
);

CREATE TABLE outbound_delivery_items (
  deliveryDocument TEXT,
  deliveryDocumentItem TEXT,
  actualDeliveryQuantity TEXT,
  batch TEXT,
  deliveryQuantityUnit TEXT,
  itemBillingBlockReason TEXT,
  plant TEXT,
  referenceSdDocument TEXT,
  referenceSdDocumentItem TEXT,
  storageLocation TEXT,
  PRIMARY KEY (deliveryDocument, deliveryDocumentItem),
  FOREIGN KEY (deliveryDocument) REFERENCES outbound_delivery_headers(deliveryDocument),
  FOREIGN KEY (referenceSdDocument) REFERENCES sales_order_headers(salesOrder)
);

-- Billing Documents
CREATE TABLE billing_document_headers (
  billingDocument TEXT PRIMARY KEY,
  billingDocumentType TEXT,
  creationDate TEXT,
  lastChangeDateTime TEXT,
  billingDocumentDate TEXT,
  billingDocumentIsCancelled INTEGER,
  cancelledBillingDocument TEXT,
  totalNetAmount TEXT,
  transactionCurrency TEXT,
  companyCode TEXT,
  fiscalYear TEXT,
  accountingDocument TEXT,
  soldToParty TEXT
);

CREATE TABLE billing_document_items (
  billingDocument TEXT,
  billingDocumentItem TEXT,
  material TEXT,
  billingQuantity TEXT,
  billingQuantityUnit TEXT,
  netAmount TEXT,
  transactionCurrency TEXT,
  referenceSdDocument TEXT,
  referenceSdDocumentItem TEXT,
  PRIMARY KEY (billingDocument, billingDocumentItem),
  FOREIGN KEY (billingDocument) REFERENCES billing_document_headers(billingDocument),
  FOREIGN KEY (referenceSdDocument) REFERENCES outbound_delivery_headers(deliveryDocument),
  FOREIGN KEY (material) REFERENCES products(product)
);

-- Business Partners (Customers)
CREATE TABLE business_partners (
  businessPartner TEXT PRIMARY KEY,
  customer TEXT,
  businessPartnerCategory TEXT,
  businessPartnerFullName TEXT,
  businessPartnerName TEXT,
  creationDate TEXT,
  createdByUser TEXT,
  lastChangeDate TEXT,
  businessPartnerIsBlocked INTEGER
);

-- Products
CREATE TABLE products (
  product TEXT PRIMARY KEY,
  productType TEXT,
  crossPlantStatus TEXT,
  creationDate TEXT,
  createdByUser TEXT,
  lastChangeDate TEXT,
  isMarkedForDeletion INTEGER,
  productOldId TEXT,
  grossWeight TEXT,
  weightUnit TEXT,
  netWeight TEXT,
  productGroup TEXT,
  baseUnit TEXT,
  division TEXT
);

-- Payments
CREATE TABLE payments_accounts_receivable (
  companyCode TEXT,
  fiscalYear TEXT,
  accountingDocument TEXT,
  accountingDocumentItem TEXT,
  clearingDate TEXT,
  clearingAccountingDocument TEXT,
  amountInTransactionCurrency TEXT,
  transactionCurrency TEXT,
  customer TEXT,
  invoiceReference TEXT,
  salesDocument TEXT,
  postingDate TEXT,
  documentDate TEXT,
  glAccount TEXT
);

-- Journal Entries
CREATE TABLE journal_entry_items_accounts_receivable (
  companyCode TEXT,
  fiscalYear TEXT,
  accountingDocument TEXT,
  accountingDocumentItem TEXT,
  glAccount TEXT,
  referenceDocument TEXT,
  transactionCurrency TEXT,
  amountInTransactionCurrency TEXT,
  postingDate TEXT,
  documentDate TEXT,
  customer TEXT,
  clearingDate TEXT,
  clearingAccountingDocument TEXT
);
"""


def get_schema_description() -> str:
    """
    Get the SAP Order-to-Cash schema description
    
    Returns:
        String containing the complete database schema
    """
    return SAP_SCHEMA


def generate_sql(user_query: str) -> str:
    """
    Generate SQL query from natural language using LLM
    
    Args:
        user_query: The user's natural language question
    
    Returns:
        SQL query string
    
    Raises:
        Exception: If SQL generation fails
    """
    try:
        client = get_client()
        schema = get_schema_description()
        
        # Construct system prompt as specified in Requirements 6.1
        system_prompt = f"""You are a SQLite analyst for a SAP Order-to-Cash ERP system.
Schema: {schema}
Rules:
- Write valid SQLite SQL only
- Return ONLY the SQL query, no explanation
- Use JOINs across tables when needed
- Never hallucinate column names — use only the schema provided
- Key relationships:
  * sales_order_items.salesOrder -> sales_order_headers.salesOrder
  * sales_order_items.material -> products.product
  * sales_order_headers.soldToParty -> business_partners.businessPartner
  * outbound_delivery_items.referenceSdDocument -> sales_order_headers.salesOrder
  * billing_document_items.referenceSdDocument -> outbound_delivery_headers.deliveryDocument
  * billing_document_items.material -> products.product

User question: {user_query}"""
        
        logger.info(f"Generating SQL for query: {user_query[:50]}...")
        
        # Get LLM response
        response = client.send_prompt(system_prompt)
        
        # Extract SQL from response - remove markdown code blocks if present
        sql_query = extract_sql_from_response(response)
        
        logger.info(f"Generated SQL: {sql_query[:100]}...")
        
        return sql_query
    
    except Exception as e:
        logger.error(f"Error generating SQL: {e}")
        raise


def extract_sql_from_response(response: str) -> str:
    """
    Extract SQL query from LLM response, removing markdown formatting
    
    Args:
        response: Raw LLM response text
    
    Returns:
        Cleaned SQL query string
    """
    # Remove markdown code blocks (```sql ... ``` or ``` ... ```)
    sql_pattern = r"```(?:sql)?\s*(.*?)\s*```"
    match = re.search(sql_pattern, response, re.DOTALL | re.IGNORECASE)
    
    if match:
        sql = match.group(1).strip()
    else:
        # No code block found, use the entire response
        sql = response.strip()
    
    # Remove any leading/trailing whitespace and semicolons
    sql = sql.strip().rstrip(';')
    
    # Find the first SQL keyword (SELECT, INSERT, UPDATE, DELETE, WITH)
    # This handles cases where LLM adds extra text before the SQL
    sql_keywords = ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'WITH', 'CREATE', 'DROP', 'ALTER']
    
    for keyword in sql_keywords:
        keyword_pos = sql.upper().find(keyword)
        if keyword_pos != -1:
            # Extract from the keyword onwards
            sql = sql[keyword_pos:]
            break
    
    return sql
