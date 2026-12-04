package com.woncoin.mts.auth.dto;

import com.woncoin.mts.auth.entity.UserRole;
import com.woncoin.mts.auth.entity.UserStatus;

public record MeResponse(String userId, UserRole role, UserStatus status) {}
