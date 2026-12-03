package com.woncoin.issuer.global.json;

import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonToken;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.ValueDeserializer;

// Jackson 기본 설정은 숫자·불리언을 문자열로 바꿔 받는다. 금액처럼 문자열로만 받아야 하는 필드에 붙여 다른 형식을 거절한다.
public class StrictStringDeserializer extends ValueDeserializer<String> {

  @Override
  public String deserialize(JsonParser parser, DeserializationContext context) {
    if (parser.currentToken() != JsonToken.VALUE_STRING) {
      return (String) context.handleUnexpectedToken(String.class, parser);
    }
    return parser.getString();
  }
}
