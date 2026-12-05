package com.woncoin.issuer.issuance.dto;

import com.woncoin.issuer.global.json.StrictStringDeserializer;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.math.BigInteger;
import java.util.UUID;
import tools.jackson.databind.annotation.JsonDeserialize;

// 수량 상한은 Broker issuance_applications의 CHECK(2^256-1), 단가 19자리는 NUMERIC(19,0)과 맞춘 값이다.
public record IssuanceApplicationRequest(
    @NotNull UUID reviewId,
    @NotNull
        @Pattern(regexp = "^[1-9][0-9]{0,77}$")
        @JsonDeserialize(using = StrictStringDeserializer.class)
        String desiredQuantity,
    @NotNull
        @Pattern(regexp = "^[1-9][0-9]{0,18}$")
        @JsonDeserialize(using = StrictStringDeserializer.class)
        String desiredUnitPrice) {

  private static final BigInteger MAX_QUANTITY = BigInteger.TWO.pow(256).subtract(BigInteger.ONE);

  @AssertTrue
  public boolean isDesiredQuantityWithinUint256() {
    return desiredQuantity == null
        || !desiredQuantity.matches("^[1-9][0-9]{0,77}$")
        || new BigInteger(desiredQuantity).compareTo(MAX_QUANTITY) <= 0;
  }
}
