package com.playroom.service;

public record AuthResult(int status, String body, String sessionId) {}
