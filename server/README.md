# Playroom Java server

Standalone Java 21 authentication server.

```sh
npm run server:start
```

The server listens on `http://localhost:8080`, stores PBKDF2-salted users in `server/data/users.json`, creates seven-day HttpOnly sessions, and serves `dist/`.

API endpoints:

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `POST /api/auth/logout`

Architecture:

- `controller/` — HTTP parsing and responses
- `service/` — authentication rules, password hashing and sessions
- `repository/` — user persistence abstraction
- `model/` — `User` and `Session` data types
