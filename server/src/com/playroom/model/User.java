package com.playroom.model;

public record User(String username, String salt, String passwordHash) {}
