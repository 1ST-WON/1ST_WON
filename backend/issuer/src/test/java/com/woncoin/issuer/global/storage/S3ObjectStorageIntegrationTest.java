package com.woncoin.issuer.global.storage;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import java.io.ByteArrayInputStream;
import java.io.FilterInputStream;
import java.io.InputStream;
import java.net.ServerSocket;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.MinIOContainer;
import org.testcontainers.containers.Network;
import org.testcontainers.containers.startupcheck.OneShotStartupCheckStrategy;
import org.testcontainers.utility.DockerImageName;
import org.testcontainers.utility.MountableFile;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.model.S3Exception;

// 버킷·앱 계정은 테스트가 만들지 않고 실제 infra/minio/init.sh 실행 결과를 쓴다.
class S3ObjectStorageIntegrationTest {

  // infra/docker-compose.storage.yml의 이미지와 같은 digest다. 바꿀 때 함께 바꾼다.
  private static final String MINIO_IMAGE =
      "cgr.dev/chainguard/minio@sha256:0e37bf3b452dbea1f62d0782961a91304e051460f3b87cfd6bc65a5acdd66560";
  private static final String ROOT_USER = "test-root";
  private static final String ROOT_PASSWORD = "test-only-root-password";
  private static final String BUCKET = "issuer-documents";
  private static final String APP_ACCESS_KEY = "test-issuer-app";
  private static final String APP_SECRET_KEY = "test-only-issuer-secret";
  private static final String OTHER_BUCKET = "other-bucket";

  private static final Network NETWORK = Network.newNetwork();
  private static final MinIOContainer MINIO =
      new MinIOContainer(
              DockerImageName.parse(MINIO_IMAGE).asCompatibleSubstituteFor("minio/minio"))
          .withUserName(ROOT_USER)
          .withPassword(ROOT_PASSWORD)
          .withNetwork(NETWORK)
          .withNetworkAliases("minio");

  private static final List<String> INIT_LOGS = new ArrayList<>();
  private static S3Client admin;

  @BeforeAll
  static void initializeWithInitScriptTwice() {
    MINIO.start();
    INIT_LOGS.add(runInitScript());
    INIT_LOGS.add(runInitScript());
    admin = client(ROOT_USER, ROOT_PASSWORD);
    admin.createBucket(request -> request.bucket(OTHER_BUCKET));
  }

  @AfterAll
  static void close() {
    if (admin != null) {
      admin.close();
    }
    MINIO.stop();
    NETWORK.close();
  }

  @Test
  void 초기화_스크립트를_같은_MinIO에_두_번_실행해도_둘_다_성공하고_앱_키를_로그에_남기지_않는다() {
    // given
    List<String> logs = INIT_LOGS;

    // when
    // then
    assertThat(logs).hasSize(2);
    assertThat(logs).allSatisfy(log -> assertThat(log).contains("MinIO 초기화 완료"));
    assertThat(logs).allSatisfy(log -> assertThat(log).doesNotContain(APP_ACCESS_KEY));
    assertThat(logs).allSatisfy(log -> assertThat(log).doesNotContain(APP_SECRET_KEY));
  }

  @Test
  void 앱_계정으로_put한_객체를_get하면_같은_바이트와_content_type이고_delete하면_사라진다() {
    // given
    byte[] content = randomBytes(1024 * 1024);
    String key = "company-documents/put-get.pdf";

    // when
    byte[] read =
        withAppStorage(storage -> {
          put(storage, key, content);
          return storage.get(key);
        });
    String contentType = admin.headObject(request -> request.bucket(BUCKET).key(key)).contentType();
    withAppStorage(storage -> {
      storage.delete(key);
      return null;
    });

    // then
    assertThat(read).isEqualTo(content);
    assertThat(contentType).isEqualTo("application/pdf");
    assertThat(catchThrowable(() -> admin.headObject(request -> request.bucket(BUCKET).key(key))))
        .isInstanceOf(NoSuchKeyException.class);
  }

  @Test
  void 앱_계정이_다른_버킷에_쓰면_설정_오류_500_COMMON_999이고_객체가_생기지_않는다() {
    // given
    String key = "company-documents/other.pdf";

    // when
    Throwable thrown =
        withStorage(
            runner(MINIO.getS3URL(), OTHER_BUCKET, APP_ACCESS_KEY, APP_SECRET_KEY),
            storage -> catchThrowable(() -> put(storage, key, randomBytes(16))));

    // then
    assertErrorCode(thrown, CommonErrorCode.INTERNAL_ERROR);
    assertThat(
            catchThrowable(
                () -> admin.headObject(request -> request.bucket(OTHER_BUCKET).key(key))))
        .isInstanceOf(NoSuchKeyException.class);
  }

  @Test
  void 앱_계정은_버킷을_만들_수_없다() {
    // given
    String bucket = "app-created-bucket";

    // when
    Throwable thrown;
    try (S3Client app = client(APP_ACCESS_KEY, APP_SECRET_KEY)) {
      thrown = catchThrowable(() -> app.createBucket(request -> request.bucket(bucket)));
    }

    // then
    assertThat(thrown)
        .isInstanceOfSatisfying(S3Exception.class, e -> assertThat(e.statusCode()).isEqualTo(403));
    assertThat(admin.listBuckets().buckets()).noneMatch(b -> b.name().equals(bucket));
  }

  @Test
  void 인증_없이_객체를_GET하면_403이다() throws Exception {
    // given
    String key = "company-documents/private.pdf";
    admin.putObject(
        request -> request.bucket(BUCKET).key(key), RequestBody.fromBytes(randomBytes(16)));

    // when
    HttpResponse<Void> response;
    try (HttpClient client = HttpClient.newHttpClient()) {
      response =
          client.send(
              HttpRequest.newBuilder(URI.create(MINIO.getS3URL() + "/" + BUCKET + "/" + key))
                  .GET()
                  .build(),
              HttpResponse.BodyHandlers.discarding());
    }

    // then
    assertThat(response.statusCode()).isEqualTo(403);
  }

  @Test
  void 비밀_키가_틀리면_설정_오류_500_COMMON_999다() {
    // given
    ApplicationContextRunner wrongSecret =
        runner(MINIO.getS3URL(), BUCKET, APP_ACCESS_KEY, "wrong-secret-value");

    // when
    Throwable thrown =
        withStorage(
            wrongSecret,
            storage ->
                catchThrowable(() -> put(storage, "company-documents/w.pdf", randomBytes(16))));

    // then
    assertErrorCode(thrown, CommonErrorCode.INTERNAL_ERROR);
  }

  @Test
  void 버킷이_없으면_설정_오류_500_COMMON_999다() {
    // given
    ApplicationContextRunner missingBucket =
        runner(MINIO.getS3URL(), "missing-bucket", ROOT_USER, ROOT_PASSWORD);

    // when
    Throwable thrown =
        withStorage(
            missingBucket,
            storage ->
                catchThrowable(() -> put(storage, "company-documents/m.pdf", randomBytes(16))));

    // then
    assertErrorCode(thrown, CommonErrorCode.INTERNAL_ERROR);
  }

  @Test
  void delete한_객체를_get하면_지금은_500_COMMON_999다() {
    // given
    String key = "company-documents/deleted.png";

    // when
    Throwable thrown =
        withAppStorage(storage -> {
          put(storage, key, randomBytes(16));
          storage.delete(key);
          return catchThrowable(() -> storage.get(key));
        });

    // then
    assertErrorCode(thrown, CommonErrorCode.INTERNAL_ERROR);
  }

  @Test
  void 없는_객체를_delete해도_예외가_나지_않는다() {
    // given
    String key = "company-documents/never-existed.pdf";

    // when
    Throwable thrown = withAppStorage(storage -> catchThrowable(() -> storage.delete(key)));

    // then
    assertThat(thrown).isNull();
  }

  @Test
  void 저장소에_연결할_수_없으면_일시_장애_503_COMMON_009다() throws Exception {
    // given
    String closedEndpoint;
    try (ServerSocket socket = new ServerSocket(0)) {
      closedEndpoint = "http://127.0.0.1:" + socket.getLocalPort();
    }

    // when
    Throwable thrown =
        withStorage(
            runner(closedEndpoint, BUCKET, APP_ACCESS_KEY, APP_SECRET_KEY),
            storage ->
                catchThrowable(() -> put(storage, "company-documents/c.pdf", randomBytes(16))));

    // then
    assertErrorCode(thrown, CommonErrorCode.SERVICE_UNAVAILABLE);
  }

  @Test
  void 연결은_되지만_응답이_없으면_전체_제한_시간_안에_일시_장애_503_COMMON_009다() throws Exception {
    // given
    try (ServerSocket silent = new ServerSocket(0)) {
      ApplicationContextRunner slow =
          runner(
                  "http://127.0.0.1:" + silent.getLocalPort(),
                  BUCKET,
                  APP_ACCESS_KEY,
                  APP_SECRET_KEY)
              .withPropertyValues(
                  "storage.api-call-attempt-timeout=200ms", "storage.api-call-timeout=1s");

      // when
      long started = System.nanoTime();
      Throwable thrown =
          withStorage(
              slow,
              storage ->
                  catchThrowable(() -> put(storage, "company-documents/s.pdf", randomBytes(16))));
      Duration elapsed = Duration.ofNanos(System.nanoTime() - started);

      // then
      assertErrorCode(thrown, CommonErrorCode.SERVICE_UNAVAILABLE);
      assertThat(elapsed).isLessThan(Duration.ofSeconds(3));
    }
  }

  @Test
  void 처음부터_다시_읽을_수_없는_스트림은_받지_않는다() {
    // given
    InputStream oneShot =
        new FilterInputStream(new ByteArrayInputStream(randomBytes(16))) {
          @Override
          public boolean markSupported() {
            return false;
          }
        };

    // when
    Throwable thrown =
        withAppStorage(storage ->
            catchThrowable(() ->
                storage.put("company-documents/one-shot.pdf", oneShot, 16, "application/pdf")));

    // then
    assertThat(thrown).isInstanceOf(IllegalArgumentException.class);
  }

  private static String runInitScript() {
    Path initScript = Path.of(System.getProperty("woncoin.infra.dir"), "minio", "init.sh");
    try (GenericContainer<?> init =
        new GenericContainer<>(DockerImageName.parse(MINIO_IMAGE))
            .withNetwork(NETWORK)
            .withCopyFileToContainer(MountableFile.forHostPath(initScript), "/init/init.sh")
            .withCreateContainerCmdModifier(cmd -> cmd.withEntrypoint("/bin/sh", "/init/init.sh"))
            .withEnv("MINIO_ROOT_USER", ROOT_USER)
            .withEnv("MINIO_ROOT_PASSWORD", ROOT_PASSWORD)
            .withEnv("ISSUER_STORAGE_BUCKET", BUCKET)
            .withEnv("ISSUER_STORAGE_ACCESS_KEY", APP_ACCESS_KEY)
            .withEnv("ISSUER_STORAGE_SECRET_KEY", APP_SECRET_KEY)
            .withStartupCheckStrategy(
                new OneShotStartupCheckStrategy().withTimeout(Duration.ofSeconds(60)))) {
      init.start();
      return init.getLogs();
    }
  }

  private static S3Client client(String accessKey, String secretKey) {
    return S3Client.builder()
        .endpointOverride(URI.create(MINIO.getS3URL()))
        .region(Region.US_EAST_1)
        .forcePathStyle(true)
        .credentialsProvider(
            StaticCredentialsProvider.create(AwsBasicCredentials.create(accessKey, secretKey)))
        .build();
  }

  private static <T> T withAppStorage(StorageAction<T> action) {
    return withStorage(runner(MINIO.getS3URL(), BUCKET, APP_ACCESS_KEY, APP_SECRET_KEY), action);
  }

  private static <T> T withStorage(ApplicationContextRunner runner, StorageAction<T> action) {
    AtomicReference<T> result = new AtomicReference<>();
    runner.run(context -> {
      assertThat(context).hasNotFailed();
      result.set(action.apply(context.getBean(ObjectStorage.class)));
    });
    return result.get();
  }

  private static ApplicationContextRunner runner(
      String endpoint, String bucket, String accessKey, String secretKey) {
    return new ApplicationContextRunner()
        .withUserConfiguration(ObjectStorageConfig.class)
        .withPropertyValues(
            "storage.endpoint=" + endpoint,
            "storage.region=us-east-1",
            "storage.bucket=" + bucket,
            "storage.access-key=" + accessKey,
            "storage.secret-key=" + secretKey,
            "storage.path-style-access=true",
            "storage.connect-timeout=2s",
            "storage.api-call-attempt-timeout=10s",
            "storage.api-call-timeout=25s");
  }

  private static void put(ObjectStorage storage, String key, byte[] content) {
    storage.put(key, new ByteArrayInputStream(content), content.length, "application/pdf");
  }

  private static void assertErrorCode(Throwable thrown, CommonErrorCode expected) {
    assertThat(thrown)
        .isInstanceOfSatisfying(
            BusinessException.class, e -> assertThat(e.getErrorCode()).isEqualTo(expected));
  }

  private static byte[] randomBytes(int size) {
    byte[] bytes = new byte[size];
    new Random(size).nextBytes(bytes);
    return bytes;
  }

  @FunctionalInterface
  private interface StorageAction<T> {
    T apply(ObjectStorage storage);
  }
}
