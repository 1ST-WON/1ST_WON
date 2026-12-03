package com.woncoin.issuer.project.dto;

import com.woncoin.common.validation.NoNullCharacter;
import com.woncoin.issuer.global.json.StrictStringDeserializer;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import tools.jackson.databind.annotation.JsonDeserialize;

// businessCost 상한 19자리는 DB NUMERIC(19,0)과 맞춘 값이다.
public record CreateProjectRequest(
    @NotNull UUID companyId,
    @NotBlank @Size(max = 100) @NoNullCharacter String name,
    @NotBlank @Size(max = 2000) @NoNullCharacter String summary,
    @NotBlank @Size(max = 2000) @NoNullCharacter String fundingPurpose,
    @NotNull
        @Pattern(regexp = "^[1-9][0-9]{0,18}$")
        @JsonDeserialize(using = StrictStringDeserializer.class)
        String businessCost) {}
