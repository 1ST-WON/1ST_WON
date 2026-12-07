package com.woncoin.broker.blockchain;

import org.web3j.crypto.Keys;

public final class BlockchainAddress {
  private BlockchainAddress() {}

  public static String checksum(String address) {
    return address == null ? null : Keys.toChecksumAddress(address);
  }
}
