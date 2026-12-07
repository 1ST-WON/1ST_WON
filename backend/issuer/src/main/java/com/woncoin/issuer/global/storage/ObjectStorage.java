package com.woncoin.issuer.global.storage;

import java.io.InputStream;

public interface ObjectStorage {

  // content는 호출한 쪽이 닫는다. 재시도 때 처음부터 다시 보내야 해서 mark/reset으로 size 바이트를 되돌려 읽을 수 있어야 한다.
  void put(String key, InputStream content, long size, String contentType);

  byte[] get(String key);

  // 저장된 크기가 maxSize를 넘으면 전부 읽지 않고 INTERNAL_ERROR로 거절한다.
  byte[] get(String key, long maxSize);

  void delete(String key);
}
