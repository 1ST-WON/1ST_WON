package com.woncoin.issuer.global.json;

import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonToken;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.ValueDeserializer;

// Jackson 기본 설정은 1.5를 1로 자르고 "1"·1e0도 숫자로 바꿔 받는다. 순번처럼 JSON 정수로만 받아야 하는 필드에 붙여
// long 범위 안의 정수 토큰만 받고 나머지는 거절한다.
public class StrictLongDeserializer extends ValueDeserializer<Long> {

  @Override
  public Long deserialize(JsonParser parser, DeserializationContext context) {
    if (parser.currentToken() != JsonToken.VALUE_NUMBER_INT) {
      return (Long) context.handleUnexpectedToken(Long.class, parser);
    }
    JsonParser.NumberType type = parser.getNumberType();
    if (type != JsonParser.NumberType.INT && type != JsonParser.NumberType.LONG) {
      return (Long) context.handleUnexpectedToken(Long.class, parser);
    }
    return parser.getLongValue();
  }
}
