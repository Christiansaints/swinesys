INSERT INTO "User"
  (id, full_name, email, username, password_hash, role, account_status, created_at, updated_at)
VALUES
  (gen_random_uuid(),
   'Admin User',
   'admin@example.com',
   'admin',
   '$2b$10$REPLACE_WITH_YOUR_HASH_HERE',
   'ADMIN',
   'ACTIVE',
   CURRENT_TIMESTAMP,
   CURRENT_TIMESTAMP)
ON CONFLICT (username) DO UPDATE
  SET password_hash = EXCLUDED.password_hash,
      role = EXCLUDED.role,
      updated_at = CURRENT_TIMESTAMP;