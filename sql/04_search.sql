-- サポートデスク (Live): Cortex Search service over the knowledge base. Run after 03_enrich.sql.
--   snow sql -c <connection> -f sql/04_search.sql
-- The app queries it with SNOWFLAKE.CORTEX.SEARCH_PREVIEW (the query text is a bind variable).
-- voyage-multilingual-2 handles Japanese; the default English model does not match well here.
USE ROLE SYSADMIN;
USE WAREHOUSE SUPPORT_DESK_WH;
USE DATABASE SUPPORT_DESK_DB;

CREATE OR REPLACE CORTEX SEARCH SERVICE KB.KB_SEARCH
  ON SEARCH_TEXT
  ATTRIBUTES PRODUCT_ID, ARTICLE_TYPE
  WAREHOUSE = SUPPORT_DESK_WH
  TARGET_LAG = '1 day'
  EMBEDDING_MODEL = 'voyage-multilingual-2'
  AS (
    SELECT ARTICLE_ID, TITLE, PRODUCT_ID, ARTICLE_TYPE, TO_VARCHAR(UPDATED_ON) AS UPDATED_ON,
      TITLE || '\n' || BODY AS SEARCH_TEXT
    FROM KB.ARTICLES
  );

GRANT USAGE ON CORTEX SEARCH SERVICE KB.KB_SEARCH TO ROLE SUPPORT_DESK_APP_ROLE;

-- Check: the three best articles for a typical inquiry.
SELECT r.value:ARTICLE_ID::STRING AS ARTICLE_ID, r.value:TITLE::STRING AS TITLE
FROM TABLE(FLATTEN(PARSE_JSON(SNOWFLAKE.CORTEX.SEARCH_PREVIEW('SUPPORT_DESK_DB.KB.KB_SEARCH',
  '{"query": "定期便を解約したいが、マイページに解約のボタンがない", "columns": ["ARTICLE_ID", "TITLE"], "limit": 3}'))['results'])) r;
