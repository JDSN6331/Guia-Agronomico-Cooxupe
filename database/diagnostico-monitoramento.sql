-- Diagnóstico somente de leitura. Execute na conexão usada pela aplicação.
BEGIN TRANSACTION READ ONLY;
SELECT current_database() AS banco, current_schema() AS schema,
       current_setting('search_path') AS search_path;
SELECT schemaname, tablename FROM pg_tables
WHERE tablename IN ('app_users', 'user_sessions', 'user_session_activity', 'profiles')
ORDER BY schemaname, tablename;
SELECT to_regclass('public.app_users') AS usuarios,
       to_regclass('public.user_sessions') AS sessoes,
       to_regclass('public.user_session_activity') AS monitoramento;
COMMIT;
