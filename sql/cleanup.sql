-- サポートデスク (Live): remove everything sql/00-06 and `snow app deploy` created.
--   snow sql -c <connection> -f sql/cleanup.sql
USE ROLE ACCOUNTADMIN;
-- The App Runtime app and its code stage / artifact repository live in SUPPORT_DESK_DB.APP.
DROP APPLICATION SERVICE IF EXISTS SUPPORT_DESK_DB.APP.SUPPORT_DESK_APP;
-- Tables, views, the Cortex Search service and the stage.
DROP DATABASE IF EXISTS SUPPORT_DESK_DB;
DROP WAREHOUSE IF EXISTS SUPPORT_DESK_WH;
DROP ROLE IF EXISTS SUPPORT_DESK_VIEWER;
DROP ROLE IF EXISTS SUPPORT_DESK_APP_ROLE;

SHOW DATABASES LIKE 'SUPPORT_DESK%';
SHOW WAREHOUSES LIKE 'SUPPORT_DESK%';
SHOW ROLES LIKE 'SUPPORT_DESK%';
