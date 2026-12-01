package com.woncoin.mts.auth.dto;

import java.time.Instant;

public record LoginResponse(String accessToken, Instant expiresAt) {}
