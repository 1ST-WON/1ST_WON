package com.woncoin.issuer.company.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record CreateCompanyRequest(
    @NotBlank @Pattern(regexp = "^[0-9]{10}$") String businessNumber,
    @NotBlank @Size(max = 100) String name) {}
