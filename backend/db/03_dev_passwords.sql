-- Local development only: gives every seeded user the password "password"
-- so you can log in (02_seed.sql uses the placeholder 'dev-hash', which
-- can't be verified). The hash is argon2, made with pwdlib like the API.
--
-- Like the other files here, this only runs when the pgdata volume is
-- empty. To apply it to an existing database: docker compose down -v

UPDATE users SET password_hash = '$argon2id$v=19$m=65536,t=3,p=4$ar17grJjqLk5yun6aWH1mQ$oRIcV4wZ9abnBw0NG/KwoCMYWKu3HApElBms4b1f1Dg'
WHERE password_hash = 'dev-hash';
