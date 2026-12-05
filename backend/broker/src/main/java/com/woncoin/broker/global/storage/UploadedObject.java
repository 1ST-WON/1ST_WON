package com.woncoin.broker.global.storage;

public final class UploadedObject {

  private final String key;
  private volatile boolean saved;

  UploadedObject(String key) {
    this.key = key;
  }

  public String key() {
    return key;
  }

  // object_ref로 행을 저장한 직후 부른다. 멱등 재생이면 불리지 않아 올린 객체가 쓰이지 않았음을 안다.
  public void markSaved() {
    saved = true;
  }

  boolean isSaved() {
    return saved;
  }
}
