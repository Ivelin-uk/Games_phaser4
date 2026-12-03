package com.playroom.repository;

import com.playroom.model.User;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class JsonUserRepository implements UserRepository {
    private final Path dataFile;
    private final Map<String, User> users = new ConcurrentHashMap<>();

    public JsonUserRepository(Path dataFile) {
        this.dataFile = dataFile;
        load();
    }

    @Override
    public Optional<User> findByUsername(String username) {
        return Optional.ofNullable(users.get(username));
    }

    @Override
    public void save(User user) {
        users.put(user.username(), user);
        persist();
    }

    private void load() {
        if (!Files.isRegularFile(dataFile)) return;
        try {
            String json = Files.readString(dataFile, StandardCharsets.UTF_8);
            Pattern record = Pattern.compile("\"([a-z0-9_]{3,24})\"\\s*:\\s*\\{\"salt\":\"([^\"]+)\",\"hash\":\"([^\"]+)\"\\}");
            Matcher matcher = record.matcher(json);
            while (matcher.find()) {
                String username = matcher.group(1);
                users.put(username, new User(username, matcher.group(2), matcher.group(3)));
            }
        } catch (IOException exception) {
            throw new IllegalStateException("Could not load users", exception);
        }
    }

    private void persist() {
        try {
            Files.createDirectories(dataFile.getParent());
            StringBuilder json = new StringBuilder("{");
            boolean first = true;
            for (User user : users.values()) {
                if (!first) json.append(',');
                first = false;
                json.append('"').append(escape(user.username())).append("\":{\"salt\":\"")
                    .append(escape(user.salt())).append("\",\"hash\":\"")
                    .append(escape(user.passwordHash())).append("\"}");
            }
            json.append('}');
            Path temp = dataFile.resolveSibling(dataFile.getFileName() + ".tmp");
            Files.writeString(temp, json, StandardCharsets.UTF_8);
            Files.move(temp, dataFile, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        } catch (IOException exception) {
            throw new IllegalStateException("Could not persist users", exception);
        }
    }

    private static String escape(String value) {
        return value.replace("\\", "\\\\").replace("\"", "\\\"");
    }
}
