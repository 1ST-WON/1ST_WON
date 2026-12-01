package com.woncoin.broker.global.security;

import java.time.Instant;

public record IssuedToken(String value, Instant expiresAt) {}
