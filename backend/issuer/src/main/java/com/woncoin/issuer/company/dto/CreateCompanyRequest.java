package com.woncoin.issuer.company.dto;

import com.woncoin.common.validation.NoNullCharacter;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record CreateCompanyRequest(
    @NotBlank @Pattern(regexp = "^[0-9]{10}$") @NoNullCharacter String businessNumber,
    @NotBlank @Size(max = 100) @NoNullCharacter String name) {}
