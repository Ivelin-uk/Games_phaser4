package com.playroom.service;

import com.playroom.model.Session;
import com.playroom.model.User;
import com.playroom.repository.UserRepository;

import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

public class AuthService {
    private static final SecureRandom RANDOM = new SecureRandom();
    private final UserRepository userRepository;
    private final Map<String, Session> sessions = new ConcurrentHashMap<>();

    public AuthService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    public AuthResult register(String username, String password) {
        username = validateCredentials(username, password);
        if (username == null) return error(400, "Невалидно потребителско име или парола.");
        if (userRepository.findByUsername(username).isPresent()) {
            return error(409, "Това потребителско име вече съществува.");
        }
        String salt = randomToken(16);
        User user = new User(username, salt, hashPassword(password, salt));
        userRepository.save(user);
        String sessionId = createSession(username);
        return new AuthResult(201, "{\"username\":\"" + escape(username) + "\"}", sessionId);
    }

    public AuthResult login(String username, String password) {
        username = normalize(username);
        if (!validUsername(username) || password.length() < 8 || password.length() > 128) {
            return error(401, "Невалидно потребителско име или парола.");
        }
        var user = userRepository.findByUsername(username);
        if (user.isEmpty() || !constantTimeEquals(user.get().passwordHash(), hashPassword(password, user.get().salt()))) {
            return error(401, "Невалидно потребителско име или парола.");
        }
        String sessionId = createSession(username);
        return new AuthResult(200, "{\"username\":\"" + escape(username) + "\"}", sessionId);
    }

    public AuthResult me(String sessionId) {
        Session session = session(sessionId);
        if (session == null) return error(401, "Не сте влезли.");
        return new AuthResult(200, "{\"username\":\"" + escape(session.username()) + "\"}", null);
    }

    public void logout(String sessionId) {
        if (sessionId != null) sessions.remove(sessionId);
    }

    private String validateCredentials(String username, String password) {
        username = normalize(username);
        if (!validUsername(username) || password.length() < 8 || password.length() > 128) {
            return null;
        }
        return username;
    }

    private boolean validUsername(String username) {
        return username.matches("[a-z0-9_]{3,24}");
    }

    private static String normalize(String username) {
        return username == null ? "" : username.trim().toLowerCase();
    }

    private Session session(String sessionId) {
        if (sessionId == null) return null;
        Session session = sessions.get(sessionId);
        if (session == null || session.expiresAt() < Instant.now().getEpochSecond()) {
            if (session != null) sessions.remove(sessionId);
            return null;
        }
        return session;
    }

    private String createSession(String username) {
        String id = UUID.randomUUID().toString();
        sessions.put(id, new Session(username, Instant.now().getEpochSecond() + 60 * 60 * 24 * 7));
        return id;
    }

    private static String randomToken(int bytes) {
        byte[] value = new byte[bytes];
        RANDOM.nextBytes(value);
        return Base64.getEncoder().encodeToString(value);
    }

    private static String hashPassword(String password, String salt) {
        try {
            PBEKeySpec spec = new PBEKeySpec(password.toCharArray(), Base64.getDecoder().decode(salt), 120_000, 256);
            byte[] hash = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
            spec.clearPassword();
            return Base64.getEncoder().encodeToString(hash);
        } catch (Exception exception) {
            throw new IllegalStateException(exception);
        }
    }

    private static boolean constantTimeEquals(String left, String right) {
        if (left == null || right == null || left.length() != right.length()) return false;
        int result = 0;
        for (int i = 0; i < left.length(); i++) result |= left.charAt(i) ^ right.charAt(i);
        return result == 0;
    }

    private static AuthResult error(int status, String message) {
        return new AuthResult(status, "{\"error\":\"" + escape(message) + "\"}", null);
    }

    private static String escape(String value) {
        return value.replace("\\", "\\\\").replace("\"", "\\\"");
    }
}
