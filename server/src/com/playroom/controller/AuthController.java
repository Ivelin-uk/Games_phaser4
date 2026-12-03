package com.playroom.controller;

import com.playroom.service.AuthResult;
import com.playroom.service.AuthService;
import com.sun.net.httpserver.HttpExchange;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class AuthController {
    private static final Pattern STRING_FIELD = Pattern.compile("\"([^\"]+)\"\\s*:\\s*\"((?:\\\\.|[^\"\\\\])*)\"");
    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    public void register(HttpExchange exchange) throws IOException {
        handleAuth(exchange, "register");
    }

    public void login(HttpExchange exchange) throws IOException {
        handleAuth(exchange, "login");
    }

    public void me(HttpExchange exchange) throws IOException {
        if (!"GET".equals(exchange.getRequestMethod())) {
            sendJson(exchange, 405, "{\"error\":\"Method not allowed.\"}", null);
            return;
        }
        AuthResult result = authService.me(cookieValue(exchange, "playroom_session"));
        sendJson(exchange, result.status(), result.body(), null);
    }

    public void logout(HttpExchange exchange) throws IOException {
        if (!"POST".equals(exchange.getRequestMethod())) {
            sendJson(exchange, 405, "{\"error\":\"Method not allowed.\"}", null);
            return;
        }
        authService.logout(cookieValue(exchange, "playroom_session"));
        exchange.getResponseHeaders().set("Set-Cookie", "playroom_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0");
        sendJson(exchange, 200, "{\"ok\":true}", null);
    }

    private void handleAuth(HttpExchange exchange, String mode) throws IOException {
        if (!"POST".equals(exchange.getRequestMethod())) {
            sendJson(exchange, 405, "{\"error\":\"Method not allowed.\"}", null);
            return;
        }
        Map<String, String> body = parseJson(readBody(exchange));
        String username = body.getOrDefault("username", "");
        String password = body.getOrDefault("password", "");
        AuthResult result = "register".equals(mode)
            ? authService.register(username, password)
            : authService.login(username, password);
        sendJson(exchange, result.status(), result.body(), result.sessionId());
    }

    private static Map<String, String> parseJson(String json) {
        Map<String, String> values = new LinkedHashMap<>();
        Matcher matcher = STRING_FIELD.matcher(json);
        while (matcher.find()) {
            values.put(matcher.group(1), matcher.group(2).replace("\\\"", "\"").replace("\\\\", "\\"));
        }
        return values;
    }

    private static String readBody(HttpExchange exchange) throws IOException {
        try (InputStream input = exchange.getRequestBody()) {
            return new String(input.readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    private static String cookieValue(HttpExchange exchange, String name) {
        String cookieHeader = exchange.getRequestHeaders().getFirst("Cookie");
        if (cookieHeader == null) return null;
        for (String cookie : cookieHeader.split(";")) {
            String[] pair = cookie.trim().split("=", 2);
            if (pair.length == 2 && pair[0].equals(name)) return pair[1];
        }
        return null;
    }

    private static void sendJson(HttpExchange exchange, int status, String body, String sessionId) throws IOException {
        exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
        exchange.getResponseHeaders().set("Cache-Control", "no-store");
        if (sessionId != null) {
            exchange.getResponseHeaders().set("Set-Cookie", "playroom_session=" + sessionId + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800");
        }
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.sendResponseHeaders(status, bytes.length);
        try (var out = exchange.getResponseBody()) {
            out.write(bytes);
        }
    }
}
