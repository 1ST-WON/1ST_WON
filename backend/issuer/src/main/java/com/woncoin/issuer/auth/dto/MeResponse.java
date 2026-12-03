package com.woncoin.issuer.auth.dto;

import com.woncoin.issuer.auth.entity.UserRole;
import com.woncoin.issuer.auth.entity.UserStatus;

public record MeResponse(String userId, UserRole role, UserStatus status) {}
