package com.woncoin.issuer.global.storage;

import com.woncoin.common.logging.ExceptionTypes;
import java.io.ByteArrayInputStream;
import java.util.UUID;
import java.util.function.Function;
import java.util.function.Predicate;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

// 업로드는 제한 시간이 길어 잠금·트랜잭션 밖에서 하고, 저장 트랜잭션이 그 키를 쓰지 않았으면 지운다.
// 삭제는 최선 노력이다. 지우지 못한 객체는 DB가 가리키지 않는 고아로 남을 뿐이라 원래 결과를 바꾸지 않고 경고만 남긴다.
@Slf4j
@Component
@RequiredArgsConstructor
public class DocumentUploader {

  private final ObjectStorage storage;

  // referenced는 새 읽기 트랜잭션에서 그 키를 가리키는 행이 있는지 본다. 커밋 단계 예외는 실제로 커밋됐을 수 있어서다.
  public <T> T upload(
      String directory,
      DocumentFile file,
      Function<UploadedObject, T> save,
      Predicate<String> referenced) {
    UploadedObject object =
        new UploadedObject(directory + "/" + UUID.randomUUID() + "." + file.format().extension());
    put(object.key(), file);
    T result;
    try {
      result = save.apply(object);
    } catch (RuntimeException e) {
      deleteIfUnreferenced(object.key(), referenced);
      throw e;
    }
    if (!object.isSaved()) {
      deleteIfUnreferenced(object.key(), referenced);
    }
    return result;
  }

  // 응답을 받지 못했어도 저장소에는 써졌을 수 있다. 아직 아무 행도 이 키를 모르므로 확인 없이 지운다.
  private void put(String key, DocumentFile file) {
    try {
      storage.put(
          key, new ByteArrayInputStream(file.content()), file.size(), file.format().contentType());
    } catch (RuntimeException e) {
      delete(key);
      throw e;
    }
  }

  private void deleteIfUnreferenced(String key, Predicate<String> referenced) {
    boolean inUse;
    try {
      inUse = referenced.test(key);
    } catch (RuntimeException e) {
      log.warn("객체를 가리키는 행이 있는지 확인하지 못해 남긴다: key={}, cause={}", key, ExceptionTypes.chain(e));
      return;
    }
    if (inUse) {
      log.warn("저장 결과가 불명확했지만 행이 객체를 가리켜 남긴다: key={}", key);
      return;
    }
    delete(key);
  }

  private void delete(String key) {
    try {
      storage.delete(key);
    } catch (RuntimeException e) {
      log.warn("쓰이지 않은 객체를 지우지 못했다: key={}, cause={}", key, ExceptionTypes.chain(e));
    }
  }
}
