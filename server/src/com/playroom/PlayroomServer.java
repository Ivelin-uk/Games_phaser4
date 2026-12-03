package com.playroom;

import com.playroom.controller.AuthController;
import com.playroom.repository.JsonUserRepository;
import com.playroom.repository.UserRepository;
import com.playroom.service.AuthService;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.file.Files;
import java.nio.file.Path;

public class PlayroomServer {
    public static void main(String[] args) throws Exception {
        UserRepository userRepository = new JsonUserRepository(Path.of("server/data/users.json"));
        AuthService authService = new AuthService(userRepository);
        AuthController authController = new AuthController(authService);

        HttpServer server = HttpServer.create(new InetSocketAddress("0.0.0.0", 8080), 0);
        server.createContext("/api/auth/register", authController::register);
        server.createContext("/api/auth/login", authController::login);
        server.createContext("/api/auth/me", authController::me);
        server.createContext("/api/auth/logout", authController::logout);
        server.createContext("/", PlayroomServer::handleStatic);
        server.setExecutor(null);
        server.start();
        System.out.println("Playroom Java server listening on http://localhost:8080");
    }

    private static void handleStatic(HttpExchange exchange) throws IOException {
        String path = exchange.getRequestURI().getPath();
        if (path.startsWith("/api/")) {
            sendText(exchange, 404, "{\"error\":\"Not found.\"}", "application/json");
            return;
        }
        if (path.equals("/")) path = "/index.html";
        Path base = Path.of("dist").toAbsolutePath().normalize();
        Path file = base.resolve(path.startsWith("/") ? path.substring(1) : path).normalize();
        if (path.endsWith("/") && Files.isDirectory(file)) file = file.resolve("index.html").normalize();
        if (!file.startsWith(base) || !Files.isRegularFile(file)) file = base.resolve("index.html");
        if (!Files.isRegularFile(file)) {
            sendText(exchange, 404, "Playroom build not found. Run npm run frontend:build.", "text/plain");
            return;
        }
        byte[] bytes = Files.readAllBytes(file);
        exchange.getResponseHeaders().set("Content-Type", contentType(file.toString()) + "; charset=utf-8");
        exchange.sendResponseHeaders(200, bytes.length);
        try (OutputStream out = exchange.getResponseBody()) {
            out.write(bytes);
        }
    }

    private static void sendText(HttpExchange exchange, int status, String body, String contentType) throws IOException {
        byte[] bytes = body.getBytes(java.nio.charset.StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", contentType + "; charset=utf-8");
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream out = exchange.getResponseBody()) {
            out.write(bytes);
        }
    }

    private static String contentType(String name) {
        if (name.endsWith(".html")) return "text/html";
        if (name.endsWith(".js")) return "application/javascript";
        if (name.endsWith(".css")) return "text/css";
        if (name.endsWith(".svg")) return "image/svg+xml";
        if (name.endsWith(".json")) return "application/json";
        return "application/octet-stream";
    }
}
