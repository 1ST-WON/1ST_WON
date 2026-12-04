package com.woncoin.issuer.global.security;

import com.woncoin.issuer.global.client.ServiceToken;

// 받는 토큰이 보내는 토큰과 같으면 한쪽이 새도 양방향이 다 뚫린다.
public final class BrokerEventToken {

  private BrokerEventToken() {}

  public static boolean usable(String inbound, String outbound) {
    return ServiceToken.usable(inbound) && !inbound.equals(outbound);
  }
}
