package com.woncoin.broker.global.web;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record ProjectNames(
    @NotNull UUID projectId, @NotBlank String projectName, @NotBlank String companyName) {}
