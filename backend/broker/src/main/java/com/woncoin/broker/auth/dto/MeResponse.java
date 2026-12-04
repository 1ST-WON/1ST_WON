package com.woncoin.broker.auth.dto;

import com.woncoin.broker.auth.entity.UserRole;
import com.woncoin.broker.auth.entity.UserStatus;

public record MeResponse(String userId, UserRole role, UserStatus status) {}
